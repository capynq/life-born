import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { LightGraph } from '../src/app/civLightGraph'
import { CivTopology } from '../src/app/civTopology'
import { CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import type { Galaxy } from '../src/galaxies/trackerTypes'
import { Camera } from '../src/render/camera'
import { edgeInk, fillInk } from '../src/render/civInk'
import { Framebuffer } from '../src/render/framebuffer'
import { CivGlass } from '../src/render/glass/civGlass'
import { Focus } from '../src/render/glass/focus'
import { glassInks } from '../src/render/glass/glassInks'
import { drawShareRing, type ShareRing } from '../src/render/glass/shareRing'
import { hash32 } from '../src/sim/rng'
import { STOCK_CAP } from '../src/systems/civ/vars'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

/* What the civilisation map builds from the joins of the lights (LB-133): when they changed, the hops through them, the share rings, and lanes at the box's seam. */

interface Light {
  sys: number
  civ: number
  x: number
  y: number
  links?: number[]
  stock?: number
}

function frameOf(lights: readonly Light[], galaxy = 1): FrameData {
  const civs = [...new Set(lights.map((l) => l.civ))]
  const rows = civs.map((civ) => {
    const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
    const own = lights.filter((l) => l.civ === civ)
    row[0] = civ
    row[1] = -1
    row[2] = own[0].sys + 5000
    row[4] = own[0].sys
    row[5] = galaxy
    row[6] = 4
    row[9] = own.length
    row[13] = -1
    row[19] = -1
    return row
  })
  return {
    count: lights.length,
    id: Int32Array.from(lights, (l) => l.sys + 5000),
    sysId: Int32Array.from(lights, (l) => l.sys),
    kind: new Uint8Array(lights.length).fill(2),
    x: Float64Array.from(lights, (l) => l.x),
    y: Float64Array.from(lights, (l) => l.y),
    civRows: Float64Array.from(rows.flat()),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: lightTable(lights.map((l) => [l.sys, l.sys + 5000, l.civ, 1, l.stock ?? STOCK_CAP, 0, 0, ...[...(l.links ?? []), -1, -1, -1, -1].slice(0, 4), -1, 0, 0, 0, 0])),
    civShips: new Float64Array(0),
    worldYear: 1e9,
  } as unknown as FrameData
}

function inputOf(frame: FrameData, zoom: number, extra: Partial<CivSceneInput> = {}, period = 0): CivSceneInput {
  const camera = new Camera()
  camera.setView(400, 240)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  camera.period = period
  return { view: { count: frame.count, kind: frame.kind, x: frame.x, y: frame.y, radius: new Float32Array(frame.count), sysId: frame.sysId, id: frame.id }, camera, at: 0, far: 0, system: 0, selected: -1, ...extra }
}

const galaxyOf = (key: number, sys: readonly number[], stars: number): Galaxy => ({ key, members: new Set(sys.map((s) => s + 5000)), stars, cx: 0, cy: 0, radius: 100 }) as unknown as Galaxy

const chain = (n: number, civ = 1, from = 0): Light[] => Array.from({ length: n }, (_, k) => ({ sys: from + k, civ, x: k * 10, y: 0, links: [k > 0 ? from + k - 1 : -1, k < n - 1 ? from + k + 1 : -1] }))

describe('the joins of the lights', () => {
  test('a stock or a flow that moves is no change; a light that changes hands, a link or a capital is', () => {
    const book = new CivBook()
    const topology = new CivTopology()
    const read = (lights: Light[]): boolean => {
      book.read(frameOf(lights))
      return topology.sync(book)
    }
    expect(read(chain(6))).toBe(true)
    expect(read(chain(6))).toBe(false)
    expect(read(chain(6).map((l) => ({ ...l, stock: 3 })))).toBe(false)
    expect(topology.version).toBe(1)
    expect(read(chain(6).map((l) => (l.sys === 5 ? { ...l, civ: 2 } : l)))).toBe(true)
    expect(read(chain(6).map((l) => (l.sys === 5 ? { ...l, civ: 2, links: [] } : l)))).toBe(true)
    expect(read(chain(5))).toBe(true)
    expect(topology.version).toBe(4)
  })

  test('the hops to the lights asked for are the true shortest, however early the search stops', () => {
    const n = 60
    const lights: Light[] = Array.from({ length: n }, (_, k) => ({ sys: 100 + k, civ: 1 + (k % 3), x: k, y: 0, links: [100 + (hash32(k, 1) % n), 100 + (hash32(k, 2) % (n / 2))].filter((s) => s !== 100 + k && k % 11 !== 0) }))
    const book = new CivBook()
    book.read(frameOf(lights))
    const graph = new LightGraph()
    graph.build(book)
    const joined = new Map<number, Set<number>>(lights.map((l) => [l.sys, new Set<number>()]))
    for (const l of lights) {
      for (const to of l.links ?? []) {
        joined.get(l.sys)!.add(to)
        joined.get(to)!.add(l.sys)
      }
    }
    const true0 = new Map([[100 + 7, 0]])
    for (const q = [107]; q.length > 0; ) {
      const a = q.shift()!
      for (const b of joined.get(a)!) {
        if (!true0.has(b)) {
          true0.set(b, true0.get(a)! + 1)
          q.push(b)
        }
      }
    }
    for (let from = 0; from < n; from += 6) {
      const rows = Int32Array.from({ length: n }, (_, r) => r)
      graph.measureFrom(107, rows, from, from + 6)
      for (let r = from; r < from + 6; r++) {
        expect(graph.hopOf(r)).toBe(true0.get(book.sys[r]) ?? Number.POSITIVE_INFINITY)
      }
    }
  })
})

describe('the share rings', () => {
  const lights = [...chain(6), ...chain(3, 2, 50).map((l) => ({ ...l, x: l.x + 5, y: 20, links: [] }))]
  const sharesOf = (galaxies: Galaxy[], records: { key: number; stars: number }[], own = lights, zoom = 0.05, period = 0) => {
    const layer = new CivLayer()
    const frame = frameOf(own)
    layer.observe(frame, 0)
    return layer.scene(inputOf(frame, zoom, { galaxies, records, far: 1 }, period))!.shares
  }

  test('each arc is its people\'s share, in founding order; only a people with lanes trades', () => {
    const [ring, ...more] = sharesOf([galaxyOf(1, lights.map((l) => l.sys), 18)], [])
    expect(more.length).toBe(0)
    expect(ring.arcs.map((a) => [a.civ, a.trades])).toEqual([[1, true], [2, false]])
    const grown = [...chain(6), ...chain(7, 2, 50).map((l) => ({ ...l, y: 20 }))]
    expect(sharesOf([galaxyOf(1, grown.map((l) => l.sys), 40)], [], grown)[0].arcs.map((a) => a.civ)).toEqual([1, 2])
    expect(ring.arcs[0].end).toBeCloseTo(1 / 3, 6)
    expect(ring.arcs[1].end).toBeCloseTo(0.5, 6)
    expect(ring.alpha).toBe(1)
  })

  test('a galaxy the page does not track, but the sim counts, has its ring too, and never a second one', () => {
    const records = [{ key: 1, stars: 18 }]
    const loose = sharesOf([], records)
    expect(loose.length).toBe(1)
    expect(loose[0].arcs[1].end).toBeCloseTo(0.5, 6)
    expect(sharesOf([galaxyOf(1, lights.map((l) => l.sys), 18)], records).length).toBe(1)
  })

  /* The coloured pixels of each people's arc, as the ring draws them. */
  const inked = (ring: ShareRing): number[] => {
    const fb = new Framebuffer(400, 240)
    drawShareRing(fb, { ...ring, arcs: ring.arcs.map((a) => ({ ...a, trades: false })) }, new Focus(), 0)
    return ring.arcs.map((a) => fb.pixels.reduce((n, p) => n + (p === edgeInk(a.hue) || p === fillInk(a.hue) ? 1 : 0), 0))
  }
  const LEAST = 5

  test('a people with one star of three hundred, or one beside a people of twenty, still shows on the ring', () => {
    const one = chain(1)
    expect(inked(sharesOf([galaxyOf(1, [0], 300)], [], one)[0])[0]).toBeGreaterThanOrEqual(LEAST)
    const two = [...chain(20), ...chain(1, 2, 50).map((l) => ({ ...l, y: 30 }))]
    const [ring] = sharesOf([galaxyOf(1, two.map((l) => l.sys), 500)], [], two)
    for (const n of inked(ring)) {
      expect(n).toBeGreaterThanOrEqual(LEAST)
    }
    expect(ring.arcs[1].end).toBeLessThan(0.2)
  })

  test('a full galaxy of many small peoples: every arc fits, none is lost and none passes the end of the ring', () => {
    const many = [...chain(60), ...Array.from({ length: 30 }, (_, k) => chain(1, k + 2, 100 + k)[0])]
    const [ring] = sharesOf([galaxyOf(1, many.map((l) => l.sys), 90)], [], many)
    const lengths = ring.arcs.map((a, k) => a.end - (k > 0 ? ring.arcs[k - 1].end : 0))
    expect(lengths.length).toBe(31)
    expect(Math.min(...lengths)).toBeGreaterThan(0)
    expect(ring.arcs[30].end).toBeLessThanOrEqual(1 + 1e-9)
  })

  test('a people that has settled no star yet has its arc for its home, in a tracked galaxy and in one the page does not track', () => {
    const layer = new CivLayer()
    const frame = frameOf(chain(1))
    const rows = frame.civRows as Float64Array
    rows[6] = 2
    rows[9] = 0
    frame.civLights = new Float64Array(0)
    layer.observe(frame, 0)
    const look = (galaxies: Galaxy[], records: { key: number; stars: number }[]): readonly ShareRing[] => layer.scene(inputOf(frame, 0.05, { galaxies, records, far: 1 }))!.shares
    const tracked = look([galaxyOf(1, [0], 300)], [])
    expect(tracked.map((r) => r.arcs.map((a) => a.civ))).toEqual([[1]])
    expect(inked(tracked[0])[0]).toBeGreaterThanOrEqual(LEAST)
    expect(look([], [{ key: 1, stars: 300 }]).map((r) => r.arcs.map((a) => a.civ))).toEqual([[1]])
  })

  test('the ring goes as its galaxy opens', () => {
    const alpha = (zoom: number): number => sharesOf([galaxyOf(1, lights.map((l) => l.sys), 18)], [], lights, zoom)[0]?.alpha ?? 0
    expect(alpha(0.05)).toBe(1)
    expect(alpha(1.6)).toBeGreaterThan(0)
    expect(alpha(1.6)).toBeLessThan(1)
    expect(alpha(4)).toBe(0)
  })

  test('at the box\'s seam a galaxy keeps one small ring', () => {
    const box = 4000
    const split = lights.map((l, k) => (k % 2 === 0 ? { ...l, x: l.x + box } : l))
    const [ring] = sharesOf([galaxyOf(1, lights.map((l) => l.sys), 18)], [], split, 0.05, box)
    expect(ring.r).toBeLessThan(12)
  })
})

describe('a star two peoples share', () => {
  test('a people at home on a star another has settled keeps its mark and banner there, and the settler holds the ground, whichever is older', () => {
    for (const [settler, young] of [[2, 1], [1, 2]]) {
      const layer = new CivLayer()
      const frame = frameOf([{ sys: 0, civ: settler, x: 0, y: 0 }, { sys: 1, civ: young, x: 400, y: 0 }])
      const rows = frame.civRows as Float64Array
      const at = [0, CIV_ROW_COLUMNS].find((o) => rows[o] === young)!
      rows[at + 2] = 5000
      rows[at + 4] = -1
      rows[at + 6] = 2
      rows[at + 9] = 0
      frame.civLights = frameOf([{ sys: 0, civ: settler, x: 0, y: 0 }]).civLights
      layer.observe(frame, 0)
      layer.map.settled = true
      const scene = layer.scene(inputOf(frame, 1, { civView: true }))!
      const { held } = scene
      const fb = new Framebuffer(400, 240)
      new CivGlass().under(fb, scene)
      const hue = held.hue[Array.from(held.civ.subarray(0, held.n)).indexOf(settler)]
      expect(glassInks(hue, 0).panes).toContain(fb.pixels[112 * 400 + 200])
      expect(Array.from(held.civ.subarray(0, held.n)).sort()).toEqual([1, 2])
      expect(layer.map.anchors.map((a) => a.civ).sort()).toEqual([1, 2])
    }
  })
})

describe('lanes at the box\'s seam', () => {
  test('a link whose two stars show as images half a box apart is no lane', () => {
    const lanes = (dx: number, box: number): number => {
      const layer = new CivLayer()
      const frame = frameOf([{ sys: 1, civ: 1, x: 0, y: 0, links: [2] }, { sys: 2, civ: 1, x: dx, y: 0, links: [1] }])
      layer.observe(frame, 0)
      return layer.scene(inputOf(frame, 1, {}, box))!.lanes.length
    }
    expect(lanes(60, 400)).toBe(1)
    expect(lanes(-190, 200)).toBe(0)
  })
})

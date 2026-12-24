import { beforeEach, describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { allTripMarks, clearCraftMarks, flowMarks } from '../src/render/craftMarks'
import { drawCraft } from '../src/render/craftDraw'
import { C } from '../src/render/palette'
import { Framebuffer } from '../src/render/framebuffer'
import { moonPathsPx } from '../src/render/moonLayout'
import { drawnPlanetPx } from '../src/render/planetSize'
import { FACE_FROM_PX } from '../src/render/sceneTraffic.constants'
import { moonAnchorInto, planetAnchorInto } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import { collectSystems } from '../src/render/sceneSystems'
import type { SystemRoster } from '../src/render/sceneState'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { familyOf } from '../src/render/ships/family'
import { shipPx } from '../src/render/ships/shipSize'
import { PURPOSE, PURPOSES } from '../src/render/ships/ships.constants'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { clearHandover } from '../src/render/trafficHandover'
import type { SystemCraft, TripCraft } from '../src/render/trafficTypes'
import { systemOfStar, type SystemSpec } from '../src/systems'
import { TRIP_CARGO, TRIP_KIND, TRIP_OUTCOME } from '../src/systems/civ/trips.constants'

/* Craft at every zoom (LB-141): on the way in or out no craft appears, vanishes or jumps, but behind a globe. */

const W = 427
const H = 267
const SEED = 5
const STEP = 1.01
const CLOSEST = 27000
/* What a craft may move in one step of 1% beyond the zoom's own pull, and what it may be long when it comes or goes. */
const JUMP_PX = 3
const GROW_PX = 1
const SPECK = 1.2

const seat = (spec: SystemSpec) => spec.planets.find((p) => p.moons.length >= 2 && p.composition === 'rocky') ?? spec.planets.find((p) => p.moons.length >= 2)

/* One system under the camera: its host, the world with the moons and another. */
function stageOf(id: number) {
  const spec = systemOfStar(SEED, id)
  const home = seat(spec)!
  const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([id]) }
  return { id, spec, home, other: spec.planets.find((p) => p !== home)!, view }
}

const stages: ReturnType<typeof stageOf>[] = []
for (let id = 7001; stages.length < 3; id++) {
  const spec = systemOfStar(SEED, id)
  if (seat(spec) !== undefined && spec.planets.length >= 4) {
    stages.push(stageOf(id))
  }
}
const first = stages[0]
const { id, spec, home, other } = first
const plain: SystemCraft = { sysId: id, civ: 4, hue: 2, seat: home.index, hops: 2, busy: 2, habitats: 0, ring: 0, builders: 4, builderCiv: 4, builderHue: 2, builderSeat: home.index, swarm: 0.4 }
const ringed: SystemCraft = { ...plain, habitats: 12, ring: 1 }

function sceneOf(craft: SystemCraft | null, flow: number, trips: TripCraft[] = [], sysId = id): CivScene {
  const civ = emptyScene()
  Object.assign(civ, { craft: craft === null ? new Map() : new Map([[id, craft]]), craftAlpha: 1, craftPace: 0.25, swarmSpin: flow, trips, tripSys: trips.length > 0 ? sysId : -1, tripLive: true, tripYear: 101, tripPace: 0.25 })
  return civ
}

interface Aim {
  planet: number
  moon: number
}

const { roster } = new SceneRenderer(W, H, SEED) as unknown as { roster: SystemRoster }
let flown = 0
const fb = new Framebuffer(W, H)

function drawAt(civ: CivScene, zoom: number, aim: Aim, t = 3, stage = first): number {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = zoom
  const p = stage.spec.planets.find((q) => q.index === aim.planet)!
  const at = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, p, t)
  if (aim.moon >= 0) {
    moonAnchorInto(at, at.x, at.y, moonPathsPx(stage.spec, p, zoom, [])[aim.moon], p.moons[aim.moon], t)
  }
  camera.x = at.x / zoom
  camera.y = at.y / zoom
  collectSystems(roster, stage.view, camera, systemViewAlpha(zoom * ART_SCALE), () => stage.spec, SEED, {} as never)
  return drawSystemTraffic(fb, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: t, showDarkMatter: false, civ }, { roster, camera, view: stage.view, seed: SEED, alpha: 1 })
}

interface Seen {
  x: number
  y: number
  len: number
  hidden: boolean
}

function marksNow(): Map<string, Seen> {
  const out = new Map<string, Seen>()
  for (const m of flowMarks()) {
    out.set(`${m.lane}:${m.id}`, { x: m.x, y: m.y, len: m.len, hidden: m.hidden })
  }
  for (const m of allTripMarks()) {
    out.set(`trip ${m.trip.id}`, { x: m.x, y: m.y, len: m.len, hidden: m.hidden })
  }
  return out
}

const inView = (m: Seen): boolean => m.x > 0 && m.y > 0 && m.x < W && m.y < H

/* The steps of a sweep where a craft in view came, went or jumped; `watched` counts the craft that were followed from one step to the next. */
let watched = 0

function breaks(civ: CivScene, aim: Aim, stage = first): string[] {
  const out: string[] = []
  let before: Map<string, Seen> | null = null
  for (let zoom = 20; zoom < CLOSEST; zoom *= STEP) {
    drawAt(civ, zoom, aim, 3, stage)
    const now = marksNow()
    for (const [key, was] of before ?? []) {
      const is = now.get(key)
      const at = `${key} at ${zoom.toFixed(0)}`
      if (is === undefined || (!inView(was) && !inView(is))) {
        if (is === undefined && inView(was) && !was.hidden && was.len > SPECK) {
          out.push(`${at}: gone, ${was.len.toFixed(1)} long`)
        }
        continue
      }
      watched += !was.hidden && !is.hidden && inView(is) ? 1 : 0
      const moved = Math.hypot(is.x - W / 2 - (was.x - W / 2) * STEP, is.y - H / 2 - (was.y - H / 2) * STEP)
      if (moved > JUMP_PX && Math.max(was.len, is.len) > SPECK) {
        out.push(`${at}: moved ${moved.toFixed(1)}`)
      }
      if (Math.abs(is.len - was.len) > GROW_PX) {
        out.push(`${at}: ${was.len.toFixed(1)} to ${is.len.toFixed(1)} long`)
      }
    }
    for (const [key, is] of now) {
      if (before !== null && !before.has(key) && inView(is) && !is.hidden && is.len > SPECK) {
        out.push(`${key} at ${zoom.toFixed(0)}: came, ${is.len.toFixed(1)} long`)
      }
    }
    before = now
  }
  return out
}

const trip = (n: number, u: number, r: Partial<TripCraft> = {}): TripCraft => ({ id: n, civ: 4, kind: TRIP_KIND.hop, fromSlot: home.index, fromMoon: -1, toSlot: other.index, toSub: -1, depart: 101, arrive: 106, cargo: TRIP_CARGO.ore, outcome: TRIP_OUTCOME.flying, u, back: false, flash: -1, ...r })

describe('a zoom from the system view to the closest globe', () => {
  beforeEach(() => {
    clearHandover()
    clearCraftMarks()
    watched = 0
  })

  const places: [string, SystemCraft, Aim][] = [
    ['a home', plain, { planet: home.index, moon: -1 }],
    ['an ordinary planet', plain, { planet: other.index, moon: -1 }],
    ['a moon', plain, { planet: home.index, moon: 0 }],
    ['another moon of the same world', plain, { planet: home.index, moon: 1 }],
    ['a ringed home', ringed, { planet: home.index, moon: -1 }],
  ]
  for (const [name, craft, aim] of places) {
    test(`${name}: no craft comes, goes or jumps`, () => {
      const found: string[] = []
      for (let from = 0; from < 3; from++) {
        for (let k = 0; k < 20; k++) {
          drawAt(sceneOf(craft, (flown += 0.41)), 200, aim)
        }
        found.push(...breaks(sceneOf(craft, flown), aim))
      }
      expect(found).toEqual([])
      expect(watched).toBeGreaterThan(3 * 720 * 2)
    }, 60000)
  }

  test('real trips keep their place too', () => {
    const rows = Array.from({ length: 24 }, (_, k) => trip(k + 1, (k + 0.5) / 24))
    expect(breaks(sceneOf(null, 0, rows), { planet: home.index, moon: -1 })).toEqual([])
    expect(watched).toBeGreaterThan(720 * 4)
  }, 60000)

  test('rows to and from moons hold their place in a moon view, in several systems', () => {
    for (const stage of stages) {
      const { home, other } = stage
      const last = home.moons.length - 1
      const rows = Array.from({ length: 96 }, (_, k) => {
        const ends: Partial<TripCraft>[] = [{ toSlot: home.index, toSub: 0 }, { fromMoon: last }, { fromSlot: other.index, toSlot: home.index, toSub: 0 }, {}]
        return trip(k + 1, ((k >> 2) + 0.5) / 24, { fromSlot: home.index, toSlot: other.index, ...ends[k % 4] })
      })
      for (const moon of [0, 1]) {
        clearHandover()
        expect(breaks(sceneOf(null, 0, rows, stage.id), { planet: home.index, moon }, stage)).toEqual([])
      }
    }
    expect(watched).toBeGreaterThan(3 * 2 * 720 * 8)
  }, 120000)

  test('a rich home shows a handful of ships at the closest zoom, never one behind a globe', () => {
    const counts: number[] = []
    for (let k = 0; k < 400; k++) {
      drawAt(sceneOf(ringed, (flown += 0.45)), CLOSEST, { planet: home.index, moon: -1 })
      counts.push(flowMarks().filter((m) => inView(m) && !m.hidden).length)
    }
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length
    console.log(`ships in view at the closest zoom: mean ${mean.toFixed(1)}, ${Math.min(...counts)} to ${Math.max(...counts)}`)
    expect(mean).toBeGreaterThan(6.5)
    expect(mean).toBeLessThan(8.5)
  })
})

describe('the size of craft', () => {
  test('one rule: on the map a dart, longer all the way in, in the order of what they carry', () => {
    for (let p = 0; p < PURPOSES; p++) {
      let last = 0
      for (let zoom = 20; zoom < CLOSEST; zoom *= 1.1) {
        const len = shipPx(p, zoom)
        expect(len).toBeGreaterThanOrEqual(last)
        last = len
      }
    }
    expect(shipPx(PURPOSE.shuttle, 200)).toBe(3)
    expect(shipPx(PURPOSE.colony, CLOSEST)).toBeGreaterThan(shipPx(PURPOSE.freighter, CLOSEST))
    expect(shipPx(PURPOSE.freighter, CLOSEST)).toBeGreaterThan(shipPx(PURPOSE.shuttle, CLOSEST))
  })

  test('a dart is a few pixels on every heading and covers no world', () => {
    const craft = { purpose: PURPOSE.shuttle, family: familyOf(1, 1, 1), len: 3, light: 0, burn: 0 }
    drawAt(sceneOf(null, 0), 200, { planet: home.index, moon: -1 })
    for (let k = 0; k < 24; k++) {
      const own = new Framebuffer(40, 40)
      own.clear(C.void)
      const n = drawCraft(own, craft, 20, 20, (k * Math.PI) / 12, false)
      expect(n).toBeGreaterThanOrEqual(5)
      expect(n).toBeLessThanOrEqual(14)
    }
  })

  test('no craft covers a world on the map', () => {
    for (let k = 0; k < 40; k++) {
      fb.clear(C.void)
      drawAt(sceneOf(ringed, (flown += 0.4)), 200, { planet: home.index, moon: -1 })
      const r = drawnPlanetPx(spec, home, 200)
      expect(r).toBeLessThan(FACE_FROM_PX)
      for (let y = Math.floor(H / 2 - r); y <= H / 2 + r; y++) {
        for (let x = Math.floor(W / 2 - r); x <= W / 2 + r; x++) {
          expect(Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2) < r && fb.get(x, y) !== C.void).toBe(false)
        }
      }
    }
  })
})

describe('a people\'s ships', () => {
  test('come from the world\'s seed and its id alone, and differ from their neighbours\'', () => {
    const one = familyOf(77, 3, 2)
    familyOf(78, 3, 2)
    expect(familyOf(77, 3, 2)).toEqual(one)
    const looks = Array.from({ length: 10 }, (_, k) => familyOf(77, k, 0))
    expect(new Set(looks.map((f) => f.body)).size).toBe(10)
    expect(familyOf(77, 3, 5)).toEqual({ ...one, hue: 5 })
    expect(Array.from({ length: 10 }, (_, k) => familyOf(78, k, 0))).not.toEqual(looks)
  })

  test('craft stand while the clocks stand, and fly when they move', () => {
    const at = (flow: number): [number, number][] => {
      drawAt(sceneOf(ringed, flow), 3000, { planet: home.index, moon: -1 })
      return flowMarks().map((m) => [m.x, m.y])
    }
    const first = at(flown)
    expect(at(flown)).toEqual(first)
    expect(at(flown + 0.3)).not.toEqual(first)
  })
})

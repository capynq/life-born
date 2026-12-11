import { describe, expect, test } from 'bun:test'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { firstDot, flowLevelOf, flowMulOf, grossOf, phaseOf, spacingOf } from '../src/app/civFlow'
import { FLOW_DASH_PX, FLOW_LANE_EVERY, FLOW_LEVELS, FLOW_MAX_DOTS, FLOW_MIN_BUSY, FLOW_SPACING_PX, FLOW_SPEED_PX } from '../src/app/civTraffic.constants'
import { RULES } from '../src/app/zoomLadder'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { PATTERN } from '../src/systems/civ/patterns'
import { STOCK_CAP } from '../src/systems/civ/vars'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

/* Trade flow on the drawn routes (LB-133): a lane carries the lights behind it toward the capital, its level sets the gap between its dots, and the dots run toward the capital at a constant pixel speed. */

interface Star {
  id: number
  sys: number
  x: number
  y: number
}

function civRow(capitalSys: number, pattern = -1): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = 1
  row[1] = -1
  row[2] = 10
  row[4] = capitalSys
  row[6] = 4
  row[9] = 3
  row[13] = pattern
  row[19] = -1
  return row
}

function light(sys: number, host: number, links: number[], stock = STOCK_CAP, share = 1, flows: number[] = []): number[] {
  const l = [...links, -1, -1, -1, -1].slice(0, 4)
  const f = [...flows, 0, 0, 0, 0].slice(0, 4)
  const row = [sys, host, 1, share, stock, 0, 0, ...l, -1, ...f]
  expect(row.length).toBe(CIV_LIGHT_COLUMNS)
  return row
}

function frameOf(stars: readonly Star[], civ: number[], lights: number[][], yearsPerSecond = 1000, worldYear = 1e9): FrameData {
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    kind: Uint8Array.from(stars.map(() => 2)),
    x: Float64Array.from(stars.map((s) => s.x)),
    y: Float64Array.from(stars.map((s) => s.y)),
    civRows: Float64Array.from(civ),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: lightTable(lights),
    civShips: new Float64Array(0),
    worldYear,
    speed: yearsPerSecond / YEARS_PER_GAME_SECOND,
    paceScale: 1,
  } as unknown as FrameData
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(400, 240)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

const viewOf = (frame: FrameData): CivSceneInput['view'] => ({ count: frame.count, kind: new Uint8Array(frame.count), x: frame.x, y: frame.y, radius: new Float32Array(frame.count), sysId: frame.sysId, id: frame.id })
const inputOf = (frame: FrameData, at: number, still = false, zoom = 2): CivSceneInput => ({ view: viewOf(frame), camera: cameraAt(zoom), at, far: 0, system: 0, selected: -1, still })

/* A star (capital, sys 100) with a hub (101) to its right; the hub has three leaves (102 to 104) and the capital one (105). */
const TREE: Star[] = [
  { id: 10, sys: 100, x: -40, y: 0 },
  { id: 11, sys: 101, x: 0, y: 0 },
  { id: 12, sys: 102, x: 30, y: -20 },
  { id: 13, sys: 103, x: 35, y: 0 },
  { id: 14, sys: 104, x: 30, y: 20 },
  { id: 15, sys: 105, x: -40, y: 30 },
]
const TREE_LINKS: Record<number, number[]> = { 100: [101, 105], 101: [100, 102, 103, 104], 102: [101], 103: [101], 104: [101], 105: [100] }
const treeLights = (order = [100, 101, 102, 103, 104, 105]): number[][] => order.map((sys) => light(sys, sys - 90, TREE_LINKS[sys]))

/* The flow's dash heads and every dot pixel of one scene. */
function sceneOf(frame: FrameData, at = 0, layer = new CivLayer(), zoom = 2): { heads: number; dots: number[]; layer: CivLayer } {
  layer.observe(frame, at)
  const dots = [...layer.scene(inputOf(frame, at, false, zoom))!.dots]
  return { heads: layer.map.tradeFlow.stats().heads, dots, layer }
}

/* Row of a system in the layer's book. */
const rowOf = (layer: CivLayer, sys: number): number => {
  for (let r = 0; r < layer.book.count; r++) {
    if (layer.book.sys[r] === sys) {
      return r
    }
  }
  return -1
}

describe('the civ trade tree', () => {
  test('a lane carries the lights behind it toward the capital', () => {
    const { layer } = sceneOf(frameOf(TREE, civRow(100), treeLights()))
    const trunk = layer.map.tradeFlow.trunk
    const r = (sys: number): number => rowOf(layer, sys)
    expect(trunk.reach[r(100)]).toBe(6)
    expect(trunk.reach[r(101)]).toBe(4)
    expect(trunk.reach[r(103)]).toBe(1)
    expect(trunk.hop[r(103)]).toBe(2)
    expect(trunk.laneOf(r(101), r(100), 101, 100)).toBe(4)
    expect(trunk.laneOf(r(100), r(101), 100, 101)).toBe(-4)
    expect(trunk.laneOf(r(102), r(101), 102, 101)).toBe(1)
  })

  test('the tree does not depend on the order of the table rows; a piece the capital cannot reach runs to its own hub', () => {
    const a = sceneOf(frameOf(TREE, civRow(100), treeLights())).layer
    const b = sceneOf(frameOf(TREE, civRow(100), treeLights([104, 102, 105, 101, 103, 100]))).layer
    for (const sys of [101, 102, 103, 104, 105]) {
      const pa = a.map.tradeFlow.trunk.parent[rowOf(a, sys)]
      const pb = b.map.tradeFlow.trunk.parent[rowOf(b, sys)]
      expect(a.book.sys[pa]).toBe(b.book.sys[pb])
    }
    const split: Record<number, number[]> = { 100: [105], 101: [102, 103, 104], 102: [101], 103: [101], 104: [101], 105: [100] }
    const c = sceneOf(frameOf(TREE, civRow(100), [100, 101, 102, 103, 104, 105].map((sys) => light(sys, sys - 90, split[sys])))).layer
    const trunk = c.map.tradeFlow.trunk
    expect(trunk.pieces).toBe(1)
    expect(trunk.reach[rowOf(c, 101)]).toBe(4)
    expect(trunk.parent[rowOf(c, 101)]).toBe(-1)
    expect(c.book.sys[trunk.parent[rowOf(c, 103)]]).toBe(101)
  })

  test('a piece joined to the capital only through another civ\'s light runs toward the capital side', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -40, y: 0 },
      { id: 11, sys: 101, x: -20, y: 0 },
      { id: 14, sys: 104, x: 0, y: 0 },
      { id: 13, sys: 103, x: 20, y: 0 },
    ]
    const other = light(101, 11, [100, 104])
    other[2] = 2
    const layer = sceneOf(frameOf(stars, civRow(100), [light(100, 10, [101]), other, light(104, 14, [101, 103]), light(103, 13, [104])])).layer
    const trunk = layer.map.tradeFlow.trunk
    expect(trunk.pieces).toBe(2)
    expect(trunk.parent[rowOf(layer, 104)]).toBe(-1)
    expect(layer.book.sys[trunk.parent[rowOf(layer, 103)]]).toBe(104)
  })
})

describe('trade flow on the drawn routes', () => {
  test('a route\'s line takes its lane\'s weight: the trunk solid, a leaf sparse, the selected civ solid', () => {
    const frame = frameOf(TREE, civRow(100), treeLights())
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const lines = [...layer.scene(inputOf(frame, 0))!.lines]
    const every = new Map<string, number>()
    for (let o = 0; o < lines.length; o += 7) {
      every.set(`${Math.round(lines[o])},${Math.round(lines[o + 2])}`, lines[o + 6])
    }
    const camera = cameraAt(2)
    const x = (wx: number): number => Math.round(camera.worldToScreenX(wx))
    const key = (a: number, b: number): number | undefined => every.get(`${x(a)},${x(b)}`) ?? every.get(`${x(b)},${x(a)}`)
    expect(key(-40, 0)).toBe(FLOW_LANE_EVERY[3])
    expect(key(-40, -40)).toBe(FLOW_LANE_EVERY[1])
    const boom = frameOf(TREE, civRow(100, PATTERN.tradeBoom), treeLights())
    const boomLayer = new CivLayer()
    boomLayer.observe(boom, 0)
    expect(boomLayer.scene(inputOf(boom, 0))!.lines[6]).toBe(FLOW_LANE_EVERY[FLOW_LEVELS])
    expect(FLOW_LANE_EVERY[FLOW_LEVELS]).toBe(1)
    expect(FLOW_LANE_EVERY[1]).toBeGreaterThan(2)
    const chosen = layer.scene({ ...inputOf(frame, 0), selected: 5 })!.lines
    for (let o = 0; o < chosen.length; o += 7) {
      expect(chosen[o + 6]).toBe(1)
    }
  })

  test('levels: none under the least busyness, then the whole log2 up to the top; spacings halve and nest', () => {
    expect(flowLevelOf(0)).toBe(-1)
    expect(flowLevelOf(FLOW_MIN_BUSY - 0.001)).toBe(-1)
    expect(flowLevelOf(Number.NaN)).toBe(-1)
    expect(flowLevelOf(FLOW_MIN_BUSY)).toBe(0)
    expect(flowLevelOf(1)).toBe(0)
    expect(flowLevelOf(2)).toBe(1)
    expect(flowLevelOf(5)).toBe(2)
    expect(flowLevelOf(8)).toBe(FLOW_LEVELS - 1)
    expect(flowLevelOf(500)).toBe(FLOW_LEVELS - 1)
    expect(spacingOf(0, 0)).toBe(FLOW_SPACING_PX)
    expect(spacingOf(1, 0)).toBe(FLOW_SPACING_PX / 2)
    expect(spacingOf(0, 1)).toBe(FLOW_SPACING_PX * 2)
    for (let t = 0; t < 5; t += 0.37) {
      const coarse = firstDot(t, 0.3, spacingOf(0, 0))
      const fine = firstDot(t, 0.3, spacingOf(2, 0))
      const k = (coarse - fine) / spacingOf(2, 0)
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6)
    }
    expect(grossOf(1, 1, STOCK_CAP, STOCK_CAP)).toBe(1)
    expect(grossOf(1, 0.8, STOCK_CAP, STOCK_CAP / 2)).toBeCloseTo(0.4, 9)
    expect(grossOf(-1, 1, STOCK_CAP, STOCK_CAP)).toBe(0)
  })

  test('the lane next to the capital is busier than a frontier leaf; a young colony\'s lane is thin or empty', () => {
    const { layer } = sceneOf(frameOf(TREE, civRow(100), treeLights()))
    const byLevel = layer.map.tradeFlow.stats().byLevel
    expect(byLevel[0]).toBe(0)
    expect(byLevel[1]).toBe(4)
    expect(byLevel[3]).toBe(1)
    const wide = (stockLeaf: number, shareLeaf: number): number => {
      const stars: Star[] = [
        { id: 10, sys: 100, x: -30, y: 0 },
        { id: 11, sys: 101, x: 30, y: 0 },
      ]
      return sceneOf(frameOf(stars, civRow(100), [light(100, 10, [101]), light(101, 11, [100], stockLeaf, shareLeaf)]), 0.3).heads
    }
    expect(wide(STOCK_CAP, 1)).toBeGreaterThan(0)
    expect(wide(16, 0.05)).toBe(0)
  })

  test('the busy lane shows more dots than a leaf lane of the same length', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -50, y: 0 },
      { id: 11, sys: 101, x: 0, y: 0 },
      { id: 12, sys: 102, x: 50, y: 0 },
      ...Array.from({ length: 8 }, (_, k) => ({ id: 20 + k, sys: 110 + k, x: k * 2, y: 30 + k })),
    ]
    const lights = [light(100, 10, [101]), light(101, 11, [100, 102, 110]), light(102, 12, [101]), ...Array.from({ length: 8 }, (_, k) => light(110 + k, 20 + k, [k === 0 ? 101 : 109 + k, ...(k < 7 ? [111 + k] : [])]))]
    let busy = 0
    let leaf = 0
    const layer = new CivLayer()
    for (let t = 0; t < 6; t += 0.25) {
      const { dots } = sceneOf(frameOf(stars, civRow(100), lights), t, layer)
      const camera = cameraAt(2)
      for (let o = 0; o < dots.length; o += 4) {
        const onAxis = Math.abs(dots[o + 1] - camera.worldToScreenY(0)) < 1
        if (onAxis && dots[o] < camera.worldToScreenX(0)) {
          busy++
        } else if (onAxis) {
          leaf++
        }
      }
    }
    expect(busy).toBeGreaterThan(3 * leaf)
    expect(leaf).toBeGreaterThan(0)
  })

  test('dots run toward the capital whatever the net link flow says', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -30, y: 0 },
      { id: 11, sys: 101, x: 30, y: 0 },
    ]
    const heading = (capital: number, flow: number): number => {
      const frame = frameOf(stars, civRow(capital), [light(100, 10, [101], STOCK_CAP, 1, [flow]), light(101, 11, [100])])
      const layer = new CivLayer()
      layer.observe(frame, 0)
      const a = [...layer.scene(inputOf(frame, 0.5))!.dots]
      const b = [...layer.scene(inputOf(frame, 0.52))!.dots]
      return Math.sign(b[0] - a[0])
    }
    expect(heading(100, 0)).toBe(-1)
    expect(heading(100, 0.5)).toBe(-1)
    expect(heading(101, 0)).toBe(1)
    expect(heading(101, -0.5)).toBe(1)
  })

  test('a lane whose capital end turns fades through no dots and comes back the other way, never jumping', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -30, y: 0 },
      { id: 11, sys: 101, x: 30, y: 0 },
    ]
    const lights = [light(100, 10, [101]), light(101, 11, [100])]
    const layer = new CivLayer()
    const counts: number[] = []
    const xs: number[] = []
    let year = 1e9
    for (let t = 0; t < 16; t += 0.1) {
      const frame = frameOf(stars, civRow(t < 1 ? 100 : 101, PATTERN.tradeBoom), lights, 1000, year++)
      layer.observe(frame, t)
      const dots = [...layer.scene(inputOf(frame, t))!.dots]
      counts.push(layer.map.tradeFlow.stats().heads)
      xs.push(dots.length === 0 ? Number.NaN : dots[0])
    }
    expect(counts[0]).toBeGreaterThan(0)
    expect(counts.some((c) => c === 0)).toBe(true)
    expect(counts[counts.length - 1]).toBeGreaterThan(0)
    expect(layer.map.tradeFlow.stats().flips).toBe(0)
    const spacing = spacingOf(1, 0)
    for (let k = 1; k < xs.length; k++) {
      if (!Number.isNaN(xs[k]) && !Number.isNaN(xs[k - 1])) {
        const step = Math.abs(xs[k] - xs[k - 1])
        const wrapped = Math.abs((step % spacing) - spacing) < 2 || step % spacing < FLOW_SPEED_PX * 0.1 + 1
        expect(step < FLOW_SPEED_PX * 0.1 + 1 || wrapped).toBe(true)
      }
    }
  })

  test('none in a dark age or a civil war, busier in a trade boom', () => {
    const frame = (pattern: number): FrameData => frameOf(TREE, civRow(100, pattern), treeLights())
    expect(sceneOf(frame(PATTERN.darkAge)).dots.length).toBe(0)
    expect(sceneOf(frame(PATTERN.civilWar)).dots.length).toBe(0)
    expect(flowMulOf(PATTERN.tradeBoom, 0)).toBe(2)
    expect(flowMulOf(PATTERN.golden, 0)).toBe(1.5)
    expect(flowMulOf(PATTERN.tradeBoom, 1)).toBe(1)
    const calm = sceneOf(frame(-1)).layer.map.tradeFlow.stats().byLevel
    const boom = sceneOf(frame(PATTERN.tradeBoom)).layer.map.tradeFlow.stats().byLevel
    expect(boom[2]).toBe(calm[1])
  })

  test('dots ride the lane only where the route is drawn, on the route between its two lights, and every dash is pale-headed', () => {
    const frame = frameOf(TREE, civRow(100), treeLights())
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const scene = layer.scene(inputOf(frame, 0.4))!
    const camera = cameraAt(2)
    expect(scene.dots.length).toBeGreaterThan(0)
    for (let o = 0; o < scene.dots.length; o += 4) {
      expect(scene.dots[o]).toBeGreaterThanOrEqual(camera.worldToScreenX(-40) - 1)
      expect(scene.dots[o]).toBeLessThanOrEqual(camera.worldToScreenX(35) + 1)
      expect(scene.dots[o + 3]).toBe(1)
    }
    expect(layer.scene({ ...inputOf(frame, 0), far: 1 })!.dots.length).toBe(0)
    expect(RULES.tradeFlow.shown({ far: 1, system: 0 })).toBe(false)
    for (let a = 0; a <= 40; a++) {
      for (let c = 0; c <= 40; c++) {
        const b = { far: a / 40, system: c / 40 }
        expect(RULES.tradeFlow.shown(b)).toBe(RULES.routes.shown(b))
      }
    }
  })

  test('they move at a constant pixel speed while the clock runs and hold while it is paused or in reduced motion', () => {
    const frame = frameOf(TREE, civRow(100), treeLights())
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const at = (t: number): number[] => [...layer.scene(inputOf(frame, t))!.dots]
    const a = at(0.5)
    const b = at(0.55)
    expect(b).not.toEqual(a)
    const paused = frameOf(TREE, civRow(100), treeLights(), 0)
    const stopped = new CivLayer()
    stopped.observe(paused, 0)
    const p = [...stopped.scene(inputOf(paused, 0))!.dots]
    expect([...stopped.scene(inputOf(paused, 3))!.dots]).toEqual(p)
    expect(p.length).toBeGreaterThan(0)
    const reduced = new CivLayer()
    reduced.observe(frame, 0)
    const r = [...reduced.scene(inputOf(frame, 0, true))!.dots]
    expect([...reduced.scene(inputOf(frame, 0.2, true))!.dots]).toEqual(r)
    expect(firstDot(1, 0, 1000) - firstDot(0, 0, 1000)).toBeCloseTo(FLOW_SPEED_PX, 9)
  })

  test('phases come from the two system ids alone, and two runs draw the same', () => {
    expect(phaseOf(100, 101)).toBe(phaseOf(101, 100))
    expect(phaseOf(100, 101)).not.toBe(phaseOf(100, 102))
    for (let s = 0; s < 50; s++) {
      expect(phaseOf(s, s + 7)).toBeGreaterThanOrEqual(0)
      expect(phaseOf(s, s + 7)).toBeLessThan(1)
    }
    const frame = frameOf(TREE, civRow(100), treeLights())
    expect(sceneOf(frame, 0.7).dots).toEqual(sceneOf(frame, 0.7).dots)
  })

  test('over the cap every lane is thinned together: the dash pixels fit and the busy lanes stay busier', () => {
    const stars: Star[] = []
    const lights: number[][] = []
    const COLS = 20
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = r * COLS + c
        stars.push({ id: k + 1, sys: 1000 + k, x: (c - 10) * 6, y: (r - 10) * 6 })
        const links = [c > 0 ? 999 + k : -1, c < COLS - 1 ? 1001 + k : -1, c === 0 && r > 0 ? 1000 + k - COLS : -1, c === 0 && r < 19 ? 1000 + k + COLS : -1].filter((s) => s >= 0)
        lights.push(light(1000 + k, k + 1, links))
      }
    }
    const frame = frameOf(stars, civRow(1000 + 10 * COLS, PATTERN.tradeBoom), lights)
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const scene = layer.scene({ ...inputOf(frame, 0.3), camera: cameraAt(3) })!
    const stats = layer.map.tradeFlow.stats()
    expect(layer.map.drawn.length).toBeGreaterThan(100)
    expect(stats.shift).toBeGreaterThan(0)
    expect(scene.dots.length / 4).toBeLessThanOrEqual(FLOW_MAX_DOTS + FLOW_DASH_PX[FLOW_LEVELS - 1] * layer.map.drawn.length)
    expect(stats.byLevel[FLOW_LEVELS]).toBeGreaterThan(0)
    expect(stats.byLevel[2]).toBeGreaterThan(0)
  })
})

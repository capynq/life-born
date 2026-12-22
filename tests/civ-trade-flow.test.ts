import { describe, expect, test } from 'bun:test'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { flowLevelOf, flowMulOf, grossOf } from '../src/app/civFlow'
import { FLOW_LEVELS, FLOW_MIN_BUSY } from '../src/app/civTraffic.constants'
import { RULES } from '../src/app/zoomLadder'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { Focus } from '../src/render/glass/focus'
import { glassInks } from '../src/render/glass/glassInks'
import { drawLanes, leadsOf, lightsKept, type Lane } from '../src/render/glass/lanes'
import { LIGHT_GAP_PX, LIGHT_LOOP_PX, LIGHT_SPEED_PX, LIGHTS_MAX } from '../src/render/glass/lanes.constants'
import { MAP_INK } from '../src/render/civInk'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { PATTERN } from '../src/systems/civ/patterns'
import { STOCK_CAP } from '../src/systems/civ/vars'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

/* Trade flow on the lanes (LB-133): a lane carries the lights behind it toward the capital, its level sets the gap between its moving lights, and they run toward the capital at a constant pixel speed. */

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

/* The lanes of one scene. */
function sceneOf(frame: FrameData, at = 0, layer = new CivLayer(), zoom = 2): { lanes: Lane[]; layer: CivLayer } {
  layer.observe(frame, at)
  return { lanes: [...layer.scene(inputOf(frame, at, false, zoom))!.lanes], layer }
}

const FB = { w: 400, h: 240 }
const NONE = new Focus()

/* The lanes drawn alone: how many lights, and the pixels. */
function drawn(lanes: readonly Lane[], flow = 0, focus = NONE): { lights: number; fb: Framebuffer } {
  const fb = new Framebuffer(FB.w, FB.h)
  return { lights: drawLanes(fb, lanes, flow, focus), fb }
}

/* The columns where a lane's lights have their heads. */
function headsOf(lane: Lane, flow: number): number[] {
  const { fb } = drawn([lane], flow)
  const inks = glassInks(lane.hue, lane.tone)
  const head = lane.level >= 2 ? MAP_INK.ship : inks.pale
  return [...fb.pixels].flatMap((p, k) => (p === head ? [k % FB.w] : [])).sort((a, b) => a - b)
}

const laneAt = (lanes: readonly Lane[], ax: number, bx: number): Lane => {
  const camera = cameraAt(2)
  return lanes.find((l) => Math.abs(l.ax - camera.worldToScreenX(ax)) < 1 && Math.abs(l.bx - camera.worldToScreenX(bx)) < 1)!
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

describe('trade flow on the lanes', () => {
  test('a lane runs from a light to the one nearer the capital, at the level of what it carries', () => {
    const { lanes } = sceneOf(frameOf(TREE, civRow(100), treeLights()))
    expect(lanes.length).toBe(5)
    expect(laneAt(lanes, 0, -40).level).toBe(2)
    expect(laneAt(lanes, -40, -40).level).toBe(0)
    expect(laneAt(lanes, 35, 0).level).toBe(0)
    expect(laneAt(lanes, -40, 0)).toBeUndefined()
    const boom = sceneOf(frameOf(TREE, civRow(100, PATTERN.tradeBoom), treeLights())).lanes
    expect(laneAt(boom, 0, -40).level).toBe(FLOW_LEVELS - 1)
  })

  test('levels: none under the least busyness, then the whole log2 up to the top; every gap divides the one before it and the loop, so a light keeps its place and its number', () => {
    expect(flowLevelOf(0)).toBe(-1)
    expect(flowLevelOf(FLOW_MIN_BUSY - 0.001)).toBe(-1)
    expect(flowLevelOf(Number.NaN)).toBe(-1)
    expect(flowLevelOf(FLOW_MIN_BUSY)).toBe(0)
    expect(flowLevelOf(1)).toBe(0)
    expect(flowLevelOf(2)).toBe(1)
    expect(flowLevelOf(5)).toBe(2)
    expect(flowLevelOf(8)).toBe(FLOW_LEVELS - 1)
    expect(flowLevelOf(500)).toBe(FLOW_LEVELS - 1)
    expect(LIGHT_GAP_PX.length).toBe(FLOW_LEVELS)
    LIGHT_GAP_PX.forEach((gap, k) => {
      expect(LIGHT_LOOP_PX % gap).toBe(0)
      expect(k === 0 || LIGHT_GAP_PX[k - 1] % gap === 0).toBe(true)
    })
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
    const stars: Star[] = [
      { id: 10, sys: 100, x: -30, y: 0 },
      { id: 11, sys: 101, x: 30, y: 0 },
    ]
    const wide = (stockLeaf: number, shareLeaf: number): number => sceneOf(frameOf(stars, civRow(100), [light(100, 10, [101]), light(101, 11, [100], stockLeaf, shareLeaf)])).lanes.length
    expect(wide(STOCK_CAP, 1)).toBe(1)
    expect(wide(16, 0.05)).toBe(0)
  })

  test('a busy lane shows more lights than a quiet one as long', () => {
    const { lanes } = sceneOf(frameOf(TREE, civRow(100, PATTERN.tradeBoom), treeLights()))
    const busy = laneAt(lanes, 0, -40)
    const long = { ...busy, civ: 2, ax: 20, bx: 380, ay: 60, by: 60, mx: 200, my: 60, length: 360 }
    const quiet = { ...long, civ: 1, level: 0, busy: 0.5 }
    const lead = { ...quiet, busy: 9 }
    const count = (l: Lane): number => drawn([lead, l]).lights - drawn([lead]).lights
    expect(count({ ...long, civ: 1, busy: 8 })).toBeGreaterThan(2 * count(quiet))
    expect(count(quiet)).toBeGreaterThan(0)
  })

  test('every people that trades has moving lights: its busiest lane carries its own in full, whatever the crowd', () => {
    const base = sceneOf(frameOf(TREE, civRow(100), treeLights())).lanes[0]
    const crowd: Lane[] = Array.from({ length: 400 }, (_, k) => ({ ...base, civ: 1, seed: k * 7919, level: 3, busy: 20 + k, ax: 0, bx: 390, ay: (k * 11) % 240, by: (k * 11) % 240, mx: 195, my: (k * 11) % 240, length: 390 }))
    const small: Lane[] = Array.from({ length: 30 }, (_, k) => ({ ...base, civ: 10 + k, seed: 50000 + k, level: 0, busy: 0.3, ax: 20, bx: 90, ay: 5 + k * 7, by: 5 + k * 7, mx: 55, my: 5 + k * 7, length: 70 }))
    expect(lightsKept([...crowd, ...small])).toBeLessThan(0.2)
    const leads = leadsOf([...crowd, ...small])
    expect(leads.size).toBe(31)
    const inks = glassInks(base.hue, base.tone)
    for (const l of small) {
      expect(leads.has(l)).toBe(true)
      const { lights, fb } = drawn([l])
      expect(lights).toBeGreaterThan(0)
      expect(fb.pixels.filter((p) => p === inks.tint).length).toBeGreaterThan(8)
    }
  })

  test('lights run toward the capital whatever the net link flow says', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -30, y: 0 },
      { id: 11, sys: 101, x: 30, y: 0 },
    ]
    const heading = (capital: number, flow: number): number => {
      const frame = frameOf(stars, civRow(capital), [light(100, 10, [101], STOCK_CAP, 1, [flow]), light(101, 11, [100])])
      const [lane] = sceneOf(frame).lanes
      const steps: number[] = []
      for (let k = 0; k < 40; k++) {
        const was = headsOf(lane, k / LIGHT_SPEED_PX)
        const now = headsOf(lane, (k + 1) / LIGHT_SPEED_PX)
        if (was.length > 0 && was.length === now.length) {
          steps.push(now[0] - was[0])
        }
      }
      expect(steps.every((d) => Math.abs(d) <= 2)).toBe(true)
      return Math.sign(steps.reduce((a, d) => a + d, 0))
    }
    expect(heading(100, 0)).toBe(-1)
    expect(heading(100, 0.5)).toBe(-1)
    expect(heading(101, 0)).toBe(1)
    expect(heading(101, -0.5)).toBe(1)
  })

  test('a lane whose capital end turns fades through none and comes back the other way, never jumping', () => {
    const stars: Star[] = [
      { id: 10, sys: 100, x: -30, y: 0 },
      { id: 11, sys: 101, x: 30, y: 0 },
    ]
    const lights = [light(100, 10, [101]), light(101, 11, [100])]
    const layer = new CivLayer()
    const ways: number[] = []
    let year = 1e9
    for (let t = 0; t < 16; t += 0.1) {
      const { lanes } = sceneOf(frameOf(stars, civRow(t < 1 ? 100 : 101, PATTERN.tradeBoom), lights, 1000, year++), t, layer)
      ways.push(lanes.length === 0 ? 0 : Math.sign(lanes[0].bx - lanes[0].ax))
    }
    expect(ways[0]).toBe(-1)
    expect(ways[ways.length - 1]).toBe(1)
    for (let k = 1; k < ways.length; k++) {
      expect(ways[k] * ways[k - 1]).not.toBe(-1)
    }
    expect(layer.map.tradeFlow.stats().flips).toBe(0)
  })

  test('none in a dark age or a civil war, busier in a trade boom', () => {
    const frame = (pattern: number): FrameData => frameOf(TREE, civRow(100, pattern), treeLights())
    expect(sceneOf(frame(PATTERN.darkAge)).lanes.length).toBe(0)
    expect(sceneOf(frame(PATTERN.civilWar)).lanes.length).toBe(0)
    expect(flowMulOf(PATTERN.tradeBoom, 0)).toBe(2)
    expect(flowMulOf(PATTERN.golden, 0)).toBe(1.5)
    expect(flowMulOf(PATTERN.tradeBoom, 1)).toBe(1)
    const calm = sceneOf(frame(-1)).layer.map.tradeFlow.stats().byLevel
    const boom = sceneOf(frame(PATTERN.tradeBoom)).layer.map.tradeFlow.stats().byLevel
    expect(boom[2]).toBe(calm[1])
  })

  test('lights stay by their lane, and lanes go from afar', () => {
    const frame = frameOf(TREE, civRow(100), treeLights())
    const { lanes, layer } = sceneOf(frame)
    const camera = cameraAt(2)
    const { fb } = drawn(lanes, 0.4)
    const xs = [...fb.pixels].flatMap((p, k) => (p === 0 ? [] : [k % FB.w]))
    expect(xs.length).toBeGreaterThan(0)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(camera.worldToScreenX(-40) - 6)
    expect(Math.max(...xs)).toBeLessThanOrEqual(camera.worldToScreenX(35) + 6)
    expect(layer.scene({ ...inputOf(frame, 0), far: 1 })!.lanes.length).toBe(0)
    expect(RULES.tradeFlow.shown({ far: 1, system: 0 })).toBe(false)
  })

  test('they move at a constant pixel speed while the clock runs and hold while it is paused or in reduced motion', () => {
    const flowAt = (layer: CivLayer, frame: FrameData, t: number, still = false): number => layer.scene(inputOf(frame, t, still))!.glass.flow
    const frame = frameOf(TREE, civRow(100), treeLights())
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const a = flowAt(layer, frame, 0.5)
    expect(flowAt(layer, frame, 0.55)).toBeGreaterThan(a)
    const paused = frameOf(TREE, civRow(100), treeLights(), 0)
    const stopped = new CivLayer()
    stopped.observe(paused, 0)
    const p = flowAt(stopped, paused, 0)
    expect(flowAt(stopped, paused, 3)).toBe(p)
    expect(stopped.scene(inputOf(paused, 3))!.lanes.length).toBeGreaterThan(0)
    const reduced = new CivLayer()
    reduced.observe(frame, 0)
    const r = flowAt(reduced, frame, 0, true)
    expect(flowAt(reduced, frame, 0.2, true)).toBe(r)
  })

  test('two runs draw the same; with a people chosen only its lanes stay', () => {
    const frame = frameOf(TREE, civRow(100), treeLights())
    const { lanes } = sceneOf(frame, 0.7)
    expect([...drawn(lanes, 0.7).fb.pixels]).toEqual([...drawn(sceneOf(frame, 0.7).lanes, 0.7).fb.pixels])
    const other = new Focus()
    other.update(99, 0, false)
    expect(drawn(lanes, 0.7, other).lights).toBe(0)
    const own = new Focus()
    own.update(1, 0, false)
    expect(drawn(lanes, 0.7, own).lights).toBeGreaterThan(0)
  })

  test('over the cap every lane is thinned together, and the busy lanes stay busier', () => {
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
    const { lanes } = layer.scene({ ...inputOf(frame, 0.3), camera: cameraAt(3) })!
    const stats = layer.map.tradeFlow.stats()
    expect(layer.map.drawn.length).toBeGreaterThan(100)
    expect(lightsKept(lanes)).toBeLessThan(1)
    expect(drawn(lanes, 0.3).lights).toBeLessThan(LIGHTS_MAX * 1.5)
    expect(stats.byLevel[FLOW_LEVELS]).toBeGreaterThan(0)
    expect(stats.byLevel[2]).toBeGreaterThan(0)
  })
})

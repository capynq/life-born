import { hash32 } from '../sim/rng'
import { effectOf, PATTERN } from '../systems/civ/patterns'
import { STOCK_CAP } from '../systems/civ/vars'
import { over } from '../render/glass/ease'
import { SHOWN_ZOOM } from '../render/glass/glass.constants'
import { LANE_BOW, LANE_BOWED, LANE_LEAST_PX } from '../render/glass/lanes.constants'
import type { CivMapBuilder, CivSceneInput } from './civMap'
import { CivTrunk } from './civTrunk'
import { FLOW_LEVELS, FLOW_MIN_BUSY, FLOW_SMOOTH_S, LANE_OFF_PX } from './civTraffic.constants'
import { RULES } from './zoomLadder'

/* Trade flow on the lanes in view (LB-133; docs/design/2026-12-11-traffic-and-zoom-levels.md 3 and 3.1: a real lane, a real volume, never a fake event). A light on a lane is a mark, not a thing: it is not picked, has no card and never arrives as news. A lane is a trade link between two lights of one civ. Its volume is how many of the civ's lights trade through it on their way to the capital (civTrunk.ts: the civ's links as a tree from its capital), times the gross figure of its two ends (a young colony's share and stock still climbing keep its lane thin), times the civ's pattern (a trade boom 2, a golden age 1.5; none in a dark age or a civil war). The sim's net link flow cannot give the volume: balanced trade nets exactly 0 on two links in three. Lights run toward the capital, which changes only when the civ's links or capital change, and a turn is eased through none, so a lane never flickers back and forth at a fast clock. This hands each lane to the renderer (render/glass/lanes.ts), which moves its lights on the traffic clock. */

/* What the civ's running pattern does to its trade: 0 for none, else the sim's flow multiplier (a trade boom 2, a golden age 1.5). */
export function flowMulOf(pattern: number, phase: number): number {
  if (pattern === PATTERN.darkAge) {
    return 0
  }
  const effect = effectOf(pattern, phase)
  return effect?.tradeCut === true ? 0 : (effect?.flow ?? 1)
}

/* How settled a lane's two ends are, 0 to 1, from their lit share and stock. */
export function grossOf(shareP: number, shareQ: number, stockP: number, stockQ: number): number {
  const stock = Math.min(stockP, stockQ) / STOCK_CAP
  return Math.max(0, Math.min(1, Math.min(shareP, shareQ))) * Math.max(0, Math.min(1, stock))
}

/* A lane's level from its busyness: -1 for none, else 0 (a frontier leaf) to FLOW_LEVELS - 1. */
export function flowLevelOf(busy: number): number {
  if (!(busy >= FLOW_MIN_BUSY)) {
    return -1
  }
  return Math.max(0, Math.min(FLOW_LEVELS - 1, Math.floor(Math.log2(busy))))
}

/* How far a lane has come in: with its zoom, and with how near its nearer end is to the view, so none appears at once. */
export function laneShown(input: Pick<CivSceneInput, 'camera' | 'far' | 'system'>, ax: number, ay: number, bx: number, by: number): number {
  const { viewW, viewH, zoom } = input.camera
  const off = (x: number, y: number): number => Math.max(0, -x, -y, x - viewW, y - viewH)
  return over(SHOWN_ZOOM, zoom) * (1 - over([0, LANE_OFF_PX], Math.min(off(ax, ay), off(bx, by)))) * RULES.tradeFlow.alpha(input)
}

export interface FlowStats {
  routes: number
  /* Lanes with no lights, then at each level. */
  byLevel: number[]
  /* Lanes whose lights turned round between scenes while shown, since the layer began (a turn eased through none is not one), and lanes whose direction toward the capital turned at all (eased or not). */
  flips: number
  turns: number
  /* Drawn lanes whose sim net flow is non-zero and runs toward the capital, against it, or is zero. */
  real: [number, number, number]
  /* Pieces of civs the capital cannot reach, and the lights it does reach, over every civ. */
  pieces: number
  fromCapital: number
}

/* The routes the flow draws on, as scratch the builder reuses: a route's index, its eased busyness, its level and whether it runs from its first light to its second. */
export class TradeFlow {
  readonly trunk = new CivTrunk()
  private route = new Int32Array(0)
  private busy = new Float32Array(0)
  private level = new Int8Array(0)
  private forward = new Uint8Array(0)
  private readonly held = new Map<number, number>()
  private readonly ways = new Map<number, boolean>()
  private readonly seen = new Set<number>()
  private heldAt = 0
  private ease = 0
  private routes = 0
  private flips = 0
  private turns = 0
  private readonly real: [number, number, number] = [0, 0, 0]

  stats(): FlowStats {
    const byLevel = new Array<number>(FLOW_LEVELS + 1).fill(0)
    for (let i = 0; i < this.routes; i++) {
      byLevel[this.level[i] + 1]++
    }
    return { routes: this.routes, byLevel, flips: this.flips, real: [...this.real], pieces: this.trunk.pieces, fromCapital: this.trunk.fromCapital, turns: this.turns }
  }

  add(m: CivMapBuilder, input: CivSceneInput): void {
    const drawn = m.drawn
    this.trunk.sync(m.book, m.shapes)
    this.fit(drawn.length)
    this.routes = drawn.length
    const at = m.fx.clock.flow
    this.ease = at > this.heldAt ? 1 - Math.exp(-(at - this.heldAt) / FLOW_SMOOTH_S) : 0
    this.heldAt = at
    this.measure(m, drawn)
    this.lay(m, input, drawn.length)
  }

  private fit(n: number): void {
    if (this.route.length < n) {
      const size = Math.max(n, this.route.length * 2, 64)
      this.route = new Int32Array(size)
      this.level = new Int8Array(size)
      this.busy = new Float32Array(size)
      this.forward = new Uint8Array(size)
    }
  }

  /* A link's busyness, signed (positive from its lower system id to its higher), eased on the traffic clock: at the default clock each table read is millions of years on, and the instantaneous figure would turn a route's dots on and off read by read. A lane whose direction toward the capital turns (the civ's links are re-read as its stars move) fades through no dots and comes back the other way, and one that turns back before then never shows the turn. A link first seen takes its value at once; one not drawn is forgotten. */
  private eased(key: number, busy: number, way: boolean): number {
    const wasWay = this.ways.get(key)
    if (wasWay !== undefined && wasWay !== way) {
      this.turns++
    }
    this.ways.set(key, way)
    const was = this.held.get(key)
    const now = was === undefined ? busy : was + (busy - was) * this.ease
    if (was !== undefined && Math.abs(was) >= FLOW_MIN_BUSY && Math.abs(now) >= FLOW_MIN_BUSY && was > 0 !== now > 0) {
      this.flips++
    }
    this.held.set(key, now)
    this.seen.add(key)
    return now
  }

  private forget(): void {
    for (const key of this.held.keys()) {
      if (!this.seen.has(key)) {
        this.held.delete(key)
        this.ways.delete(key)
      }
    }
    this.seen.clear()
  }

  private measure(m: CivMapBuilder, drawn: readonly number[]): void {
    const b = m.book
    const { routes } = m.shapes
    this.real.fill(0)
    for (let i = 0; i < drawn.length; i++) {
      const k = drawn[i]
      const p = routes[2 * k]
      const q = routes[2 * k + 1]
      const info = b.civs.get(b.civ[p])
      const mul = info === undefined ? 0 : flowMulOf(info.pattern, m.fx.phase.get(info.id) ?? 0)
      const lane = this.trunk.laneOf(p, q, b.sys[p], b.sys[q])
      const busy = mul === 0 ? 0 : Math.abs(lane) * grossOf(b.share[p], b.share[q], b.stock[p], b.stock[q]) * mul
      const lowFirst = b.sys[p] < b.sys[q]
      const key = Math.min(b.sys[p], b.sys[q]) * 1048576 + Math.max(b.sys[p], b.sys[q])
      const net = b.flowToward(p, b.sys[q]) - b.flowToward(q, b.sys[p])
      this.real[net === 0 ? 2 : net > 0 === lane > 0 ? 0 : 1]++
      const held = this.eased(key, lane > 0 === lowFirst ? busy : -busy, lane > 0 === lowFirst)
      this.route[i] = k
      this.busy[i] = Math.abs(held)
      this.level[i] = flowLevelOf(Math.abs(held))
      this.forward[i] = held > 0 === lowFirst ? 1 : 0
    }
    this.forget()
  }

  /* Each lane with trade on it, from the light its goods leave to the one they run to, bowed aside by a side of its own. */
  private lay(m: CivMapBuilder, input: CivSceneInput, n: number): void {
    const b = m.book
    const { routes } = m.shapes
    const lanes = m.scene.lanes
    for (let i = 0; i < n; i++) {
      if (this.level[i] < 0) {
        continue
      }
      const from = routes[2 * this.route[i] + (this.forward[i] === 1 ? 0 : 1)]
      const to = routes[2 * this.route[i] + (this.forward[i] === 1 ? 1 : 0)]
      const ax = m.rowX[from]
      const ay = m.rowY[from]
      const bx = m.rowX[to]
      const by = m.rowY[to]
      const span = Math.hypot(bx - ax, by - ay)
      const shown = laneShown(input, ax, ay, bx, by)
      const hue = m.hues.hueOf(b.civ[from])
      if (hue < 0 || shown <= 0 || !(span >= LANE_LEAST_PX)) {
        continue
      }
      const seed = hash32(Math.min(b.sys[from], b.sys[to]), Math.max(b.sys[from], b.sys[to]))
      const bow = LANE_BOW * ((seed & 1) === 1 ? 1 : -1) * (b.sys[from] < b.sys[to] ? 1 : -1)
      lanes.push({ civ: b.civ[from], hue, tone: m.hues.patternOf(b.civ[from]), level: this.level[i], busy: this.busy[i], ax, ay, bx, by, mx: (ax + bx) / 2 - (by - ay) * bow, my: (ay + by) / 2 + (bx - ax) * bow, length: span * LANE_BOWED, seed, shown })
    }
  }
}

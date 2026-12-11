import { hash32 } from '../sim/rng'
import { effectOf, PATTERN } from '../systems/civ/patterns'
import { STOCK_CAP } from '../systems/civ/vars'
import { edgeInk, MAP_INK } from '../render/civInk'
import { LINE } from '../render/civMarks'
import type { CivMapBuilder } from './civMap'
import { CivTrunk } from './civTrunk'
import { FLOW_DASH_PX, FLOW_END_SHARE, FLOW_LANE_EVERY, FLOW_LEVELS, FLOW_MAX_DOTS, FLOW_MAX_SHIFT, FLOW_MIN_BUSY, FLOW_PHASE_PX, FLOW_SMOOTH_S, FLOW_SPACING_PX, FLOW_SPEED_PX } from './civTraffic.constants'

/* Trade flow on the drawn routes (LB-133 step 2; design 3 and 3.1: a real lane, a real volume, never a fake event). A dot is a mark, not a thing: it is not picked, has no card and never arrives as news. The lane is a route the galaxy layer already draws (a trade link between two lights of one civ). Its volume is how many of the civ's lights trade through it on their way to the capital (civTrunk.ts: the civ's links as a tree from its capital), times the gross figure of its two ends (a young colony's share and stock still climbing keep its lane thin), times the civ's pattern (a trade boom 2, a golden age 1.5; none in a dark age or a civil war). The sim's net link flow cannot give the volume: balanced trade nets exactly 0 on two links in three. Dots run toward the capital, which changes only when the civ's links or capital change, and a turn is eased through no dots, so a lane never flickers back and forth at a fast clock. A lane's level (civTraffic.constants) sets the gap between its dots: dots sit every `spacing` pixels on a line that moves at FLOW_SPEED_PX, from a phase of the lane's two system ids, and every spacing is a power of two of one base, so a lane whose level changes gains or loses dots and none jumps. Motion rides the traffic clock (still while the game is paused). A dot is a short solid dash, a pale head (the shared edge grey, so it reads on every hue and over the civ's own route) and a tail in the civ's edge ink, either drawn or not: a dithered alpha on a moving pixel blinks as it crosses the Bayer cells. */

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

/* The gap between a lane's dots in pixels at a level, after `shift` doublings for the frame's cap. */
export function spacingOf(level: number, shift: number): number {
  return FLOW_SPACING_PX * 2 ** (shift - level)
}

/* A link's phase, 0 to 1, from its two systems only. */
export function phaseOf(sysA: number, sysB: number): number {
  return hash32(Math.min(sysA, sysB), Math.max(sysA, sysB)) / 4294967296
}

/* How far the first dot is from the lane's source, in pixels, at traffic clock `flow`: the next ones follow every `spacing`. */
export function firstDot(flow: number, phase: number, spacing: number): number {
  const d = flow * FLOW_SPEED_PX + phase * FLOW_PHASE_PX
  return d - Math.floor(d / spacing) * spacing
}

export interface FlowStats {
  routes: number
  /* Lanes with no dots, then at each level. */
  byLevel: number[]
  /* Dash heads drawn in the last scene. */
  heads: number
  shift: number
  /* Lanes whose dots turned round between scenes while shown, since the layer began (a turn eased through no dots is not one), and lanes whose direction toward the capital turned at all (eased or not). */
  flips: number
  turns: number
  /* Drawn lanes whose sim net flow is non-zero and runs toward the capital, against it, or is zero. */
  real: [number, number, number]
  /* Pieces of civs the capital cannot reach, and the lights it does reach, over every civ. */
  pieces: number
  fromCapital: number
}

/* The routes the flow draws on, as scratch the builder reuses: a route's index, its eased busyness, its level, its length and whether it runs from its first light to its second. */
export class TradeFlow {
  readonly trunk = new CivTrunk()
  private route = new Int32Array(0)
  private level = new Int8Array(0)
  private length = new Float32Array(0)
  private forward = new Uint8Array(0)
  private readonly held = new Map<number, number>()
  private readonly ways = new Map<number, boolean>()
  private readonly seen = new Set<number>()
  private heldAt = 0
  private ease = 0
  private routes = 0
  private shift = 0
  private heads = 0
  private flips = 0
  private turns = 0
  private readonly real: [number, number, number] = [0, 0, 0]

  stats(): FlowStats {
    const byLevel = new Array<number>(FLOW_LEVELS + 1).fill(0)
    for (let i = 0; i < this.routes; i++) {
      byLevel[this.level[i] + 1]++
    }
    return { routes: this.routes, byLevel, heads: this.heads, shift: this.shift, flips: this.flips, real: [...this.real], pieces: this.trunk.pieces, fromCapital: this.trunk.fromCapital, turns: this.turns }
  }

  add(m: CivMapBuilder): void {
    const drawn = m.drawn
    this.trunk.sync(m.book, m.shapes)
    this.fit(drawn.length)
    this.routes = drawn.length
    const at = m.fx.clock.flow
    this.ease = at > this.heldAt ? 1 - Math.exp(-(at - this.heldAt) / FLOW_SMOOTH_S) : 0
    this.heldAt = at
    let total = this.measure(m, drawn)
    this.shift = 0
    while (total > FLOW_MAX_DOTS && this.shift < FLOW_MAX_SHIFT) {
      this.shift++
      total = this.total(drawn.length)
    }
    this.weigh(m, drawn.length)
    this.emit(m, drawn.length)
  }

  /* Each drawn route's line takes its lane's weight (FLOW_LANE_EVERY): a quiet or frontier lane is sparse dots, a trunk lane solid, so the busy core reads in a still frame. The selected civ's routes stay solid. addRoutes pushes one line per drawn route, in order. */
  private weigh(m: CivMapBuilder, n: number): void {
    const lines = m.scene.lines
    if (lines.length !== n * LINE) {
      return
    }
    for (let i = 0; i < n; i++) {
      const o = i * LINE + 6
      lines[o] = lines[o] === 1 ? 1 : FLOW_LANE_EVERY[this.level[i] + 1]
    }
  }

  private fit(n: number): void {
    if (this.route.length < n) {
      const size = Math.max(n, this.route.length * 2, 64)
      this.route = new Int32Array(size)
      this.level = new Int8Array(size)
      this.length = new Float32Array(size)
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

  private measure(m: CivMapBuilder, drawn: readonly number[]): number {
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
      this.level[i] = flowLevelOf(Math.abs(held))
      this.forward[i] = held > 0 === lowFirst ? 1 : 0
      this.length[i] = Math.hypot(m.rowX[q] - m.rowX[p], m.rowY[q] - m.rowY[p])
    }
    this.forget()
    return this.total(drawn.length)
  }

  /* The dash pixels the lanes would draw at the current shift. */
  private total(n: number): number {
    let sum = 0
    for (let i = 0; i < n; i++) {
      const level = this.level[i]
      if (level >= 0) {
        sum += (this.length[i] / spacingOf(level, this.shift)) * FLOW_DASH_PX[level]
      }
    }
    return sum
  }

  private emit(m: CivMapBuilder, n: number): void {
    const b = m.book
    const flow = m.fx.clock.flow
    const { routes } = m.shapes
    const dots = m.scene.dots
    this.heads = 0
    for (let i = 0; i < n; i++) {
      const level = this.level[i]
      const length = this.length[i]
      if (level < 0 || !(length >= 1)) {
        continue
      }
      const k = this.route[i]
      let p = routes[2 * k]
      let q = routes[2 * k + 1]
      const hue = m.hues.hueOf(b.civ[p])
      if (hue < 0) {
        continue
      }
      const phase = phaseOf(b.sys[p], b.sys[q])
      if (this.forward[i] === 0) {
        const swap = p
        p = q
        q = swap
      }
      const ax = m.rowX[p]
      const ay = m.rowY[p]
      const ux = (m.rowX[q] - ax) / length
      const uy = (m.rowY[q] - ay) / length
      const spacing = spacingOf(level, this.shift)
      const dash = FLOW_DASH_PX[level]
      const lo = FLOW_END_SHARE * length
      const hi = length - lo
      const head = MAP_INK.sharedEdge
      const tail = edgeInk(hue)
      for (let d = firstDot(flow, phase, spacing); d < hi; d += spacing) {
        if (d <= lo) {
          continue
        }
        for (let t = dash - 1; t > 0; t--) {
          const back = Math.max(lo, d - t)
          dots.push(ax + ux * back, ay + uy * back, tail, 1)
        }
        dots.push(ax + ux * d, ay + uy * d, head, 1)
        this.heads++
      }
    }
  }
}

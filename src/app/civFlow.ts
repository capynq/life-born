import { hash32 } from '../sim/rng'
import { CIV } from '../systems/civ/config'
import { effectOf, PATTERN } from '../systems/civ/patterns'
import { MAP_INK } from '../render/civInk'
import type { CivMapBuilder } from './civMap'
import { FLOW_COEF_CAP, FLOW_DASH_PX, FLOW_END_SHARE, FLOW_MAX_DOTS, FLOW_MAX_PER_ROUTE, FLOW_MIN, FLOW_SMOOTH_S, FLOW_SPACING_PX, FLOW_SPEED_PX, FLOW_STEP } from './civTraffic.constants'

/* Trade flow on the drawn routes (LB-133 step 2; design 3 and 3.1: a real lane, a real volume, never a fake event). A dot is a mark, not a thing: it is not picked, has no card and never arrives as news. The lane is a route the galaxy layer already draws (a trade link between two lights of one civ). The volume is the sim's own transfer on that link (systems/civ/trade.ts: min(0.5, 0.25 x flowMul) x the gap of the two lights' stock, per link update), from the stock the lights ship; the dots run from the richer light to the poorer, the transfer eased per link over FLOW_SMOOTH_S of traffic time. The sim ships no per-link flow, so this is the instantaneous gap, not a measured transfer. A civ in a dark age, or in a civil war (the sim's tradeCut), has none. Motion rides the traffic clock (still while the game is paused), at a constant pixel speed, each link's dots offset by a phase of its two systems' ids, so nothing depends on frame order. A dot is a short solid dash in the shared neutral grey (the civ's own inks vanish into its territory and routes, and the grey is no brighter than a route), either drawn or not (alpha 1 or 0, a hidden one kept so a route's count stays its own): a dithered alpha on a moving pixel blinks as it crosses the Bayer cells. */

/* What the civ's running pattern does to its trade: 0 for none, else the sim's flow multiplier (a trade boom 2, a golden age 1.5). */
export function flowMulOf(pattern: number, phase: number): number {
  if (pattern === PATTERN.darkAge) {
    return 0
  }
  const effect = effectOf(pattern, phase)
  return effect?.tradeCut === true ? 0 : (effect?.flow ?? 1)
}

/* The transfer a link carries, in the sim's units of stock, from the gap of its two lights. */
export function transferOf(gap: number, mul: number): number {
  return Math.min(FLOW_COEF_CAP, CIV.flow * mul) * Math.abs(gap)
}

/* How many dots a transfer shows: one at FLOW_MIN, one more each FLOW_STEP times more. */
export function dotCountOf(transfer: number): number {
  return transfer < FLOW_MIN ? 0 : Math.min(FLOW_MAX_PER_ROUTE, 1 + Math.floor(Math.log(transfer / FLOW_MIN) / Math.log(FLOW_STEP)))
}

/* How many of a route's dots fit on `length` pixels. */
export function dotsThatFit(count: number, length: number): number {
  return Math.min(count, length < 2 * FLOW_SPACING_PX ? 1 : length < 4 * FLOW_SPACING_PX ? 2 : FLOW_MAX_PER_ROUTE)
}

/* A link's phase, 0 to 1, from its two systems only. */
export function phaseOf(sysA: number, sysB: number): number {
  return hash32(Math.min(sysA, sysB), Math.max(sysA, sysB)) / 4294967296
}

/* Dot k takes slot SLOTS[k] of FLOW_MAX_PER_ROUTE evenly spaced slots, so a route whose count changes between table reads keeps its other dots where they were: two dots are half a route apart, three fill three quarters, four are even. */
const SLOTS = [0, 2, 1, 3] as const

/* Where dot k sits on a route of `length` pixels, 0 to 1, at traffic clock `flow`. */
export function dotPlace(flow: number, length: number, phase: number, k: number): number {
  const u = flow * (FLOW_SPEED_PX / length) + phase + SLOTS[k] / FLOW_MAX_PER_ROUTE
  return u - Math.floor(u)
}

/* The routes the flow draws on, as scratch the builder reuses: a route's index, its transfer and its dot count. */
export class TradeFlow {
  private route = new Int32Array(0)
  private transfer = new Float64Array(0)
  private count = new Uint8Array(0)
  private forward = new Uint8Array(0)
  private keys = new Float64Array(0)
  private readonly held = new Map<number, number>()
  private readonly seen = new Set<number>()
  private heldAt = 0

  add(m: CivMapBuilder): void {
    const drawn = m.drawn
    this.fit(drawn.length)
    const at = m.fx.clock.flow
    this.ease = at > this.heldAt ? 1 - Math.exp(-(at - this.heldAt) / FLOW_SMOOTH_S) : 0
    this.heldAt = at
    const total = this.measure(m, drawn)
    if (total > FLOW_MAX_DOTS) {
      this.thin(drawn.length)
    }
    this.emit(m, drawn.length)
  }

  private fit(n: number): void {
    if (this.route.length < n) {
      const size = Math.max(n, this.route.length * 2, 64)
      this.route = new Int32Array(size)
      this.transfer = new Float64Array(size)
      this.count = new Uint8Array(size)
      this.keys = new Float64Array(size)
      this.forward = new Uint8Array(size)
    }
  }

  private ease = 0

  /* A link's signed transfer, positive from its lower system id to its higher, eased on the traffic clock: at the default clock each table read is millions of years on, and the instantaneous gap would turn a route's dots on and off and back read by read. A link first seen takes its value at once; one not drawn is forgotten. */
  private eased(sysA: number, sysB: number, signed: number): number {
    const key = Math.min(sysA, sysB) * 1048576 + Math.max(sysA, sysB)
    const was = this.held.get(key)
    const now = was === undefined ? signed : was + (signed - was) * this.ease
    this.held.set(key, now)
    this.seen.add(key)
    return now
  }

  private forget(): void {
    for (const key of this.held.keys()) {
      if (!this.seen.has(key)) {
        this.held.delete(key)
      }
    }
    this.seen.clear()
  }

  private measure(m: CivMapBuilder, drawn: readonly number[]): number {
    const b = m.book
    const { routes } = m.shapes
    let total = 0
    for (let i = 0; i < drawn.length; i++) {
      const k = drawn[i]
      const p = routes[2 * k]
      const q = routes[2 * k + 1]
      const info = b.civs.get(b.civ[p])
      const mul = info === undefined ? 0 : flowMulOf(info.pattern, m.fx.phase.get(info.id) ?? 0)
      const gap = b.stock[p] - b.stock[q]
      const signed = (mul === 0 ? 0 : transferOf(gap, mul)) * (gap < 0 === b.sys[p] < b.sys[q] ? -1 : 1)
      const held = this.eased(b.sys[p], b.sys[q], signed)
      this.route[i] = k
      this.transfer[i] = Math.abs(held)
      this.forward[i] = held > 0 === b.sys[p] < b.sys[q] ? 1 : 0
      this.count[i] = dotCountOf(Math.abs(held))
      total += this.count[i]
    }
    this.forget()
    return total
  }

  /* Over the cap: the routes are kept by rank of transfer, largest first (the index breaks a tie), until the cap is met. */
  private thin(n: number): void {
    for (let i = 0; i < n; i++) {
      this.keys[i] = Math.min(1e9, Math.round(this.transfer[i] * 1e6)) * 4096 + (4095 - Math.min(4095, i))
    }
    const order = this.keys.subarray(0, n).slice().sort()
    let budget = FLOW_MAX_DOTS
    const keep = new Uint8Array(n)
    for (let r = n - 1; r >= 0; r--) {
      const i = 4095 - (order[r] % 4096)
      if (i < n && this.count[i] > 0 && budget >= this.count[i]) {
        budget -= this.count[i]
        keep[i] = 1
      }
    }
    for (let i = 0; i < n; i++) {
      if (keep[i] === 0) {
        this.count[i] = 0
      }
    }
  }

  private emit(m: CivMapBuilder, n: number): void {
    const b = m.book
    const flow = m.fx.clock.flow
    const { routes } = m.shapes
    const dots = m.scene.dots
    for (let i = 0; i < n; i++) {
      const c = this.count[i]
      if (c === 0) {
        continue
      }
      const k = this.route[i]
      let p = routes[2 * k]
      let q = routes[2 * k + 1]
      const phase = phaseOf(b.sys[p], b.sys[q])
      if (this.forward[i] === 0) {
        const swap = p
        p = q
        q = swap
      }
      const ax = m.rowX[p]
      const ay = m.rowY[p]
      const dx = m.rowX[q] - ax
      const dy = m.rowY[q] - ay
      const length = Math.hypot(dx, dy)
      const hue = m.hues.hueOf(b.civ[p])
      if (length < 1 || hue < 0) {
        continue
      }
      const shown = dotsThatFit(c, length)
      for (let j = 0; j < c; j++) {
        const u = dotPlace(flow, length, phase, j)
        const alpha = j < shown && u > FLOW_END_SHARE && u < 1 - FLOW_END_SHARE ? 1 : 0
        for (let t = 0; t < FLOW_DASH_PX; t++) {
          const v = u - t / length
          dots.push(ax + dx * v, ay + dy * v, MAP_INK.endedEdge, alpha)
        }
      }
    }
  }
}

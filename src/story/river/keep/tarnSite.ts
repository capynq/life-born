import { hash, TAU } from '../../base/math'
import { isOwn } from '../../land/edge/core'
import type { Barred } from '../../land/edge/lots'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { DRAIN, SITE } from '../river.constants'
import { Drain } from '../run/drain'
import type { Relief } from '../run/relief'

/* Where a tarn can lie: its middle, how large it is, where its water would go over its rim, and the way from there on. */
export interface TarnSite extends Cell {
  r: number
  mouth: Cell
  trail: Cell[]
}

const between = (a: Cell, b: Cell): number => Math.hypot(a.col - b.col, (a.row - b.row) / FORE)

/* The way of the water from a place on, as squares of the drain. */
function wayFrom(drain: Drain, from: Cell): Cell[] {
  const out: Cell[] = []
  for (let k = drain.at(from); out.length * DRAIN.side < SITE.far * 2; k = drain.next[k]) {
    out.push(drain.cell(k))
    if (drain.next[k] === k) {
      break
    }
  }
  return out
}

/* The way as long as it leads away: over level ground it may come back to where it began, and no trickle does. */
function awayFrom(at: Cell, way: readonly Cell[]): Cell[] {
  let most = 0
  const back = way.findIndex((q) => {
    const d = between(q, at)
    most = Math.max(most, d)
    return d < most - SITE.back
  })
  return back < 0 ? [...way] : way.slice(0, back)
}

/* Its corners are cut until it winds as water does. */
export function wound(way: readonly Cell[]): Cell[] {
  let all = [...way]
  for (let q = 0; q < SITE.winds && all.length > 2; q++) {
    all = [all[0], ...all.slice(1).flatMap((b, k) => [0.25, 0.75].map((f) => ({ col: all[k].col + (b.col - all[k].col) * f, row: all[k].row + (b.row - all[k].row) * f }))), all[all.length - 1]]
  }
  return all
}

/* Whether the ground is even enough about a place, and dry. */
function isFit(g: Relief, far: Float32Array, { col, row }: Cell, r: number): boolean {
  const wide = r + SITE.rim
  if (!isOwn({ col, row }) || far[row * g.w + col] < wide + SITE.shore || g.wet[row * g.w + col] > 0) {
    return false
  }
  let low = Infinity
  let high = -Infinity
  for (let k = 0; k < SITE.looks; k++) {
    const a = (k / SITE.looks) * TAU
    const at = g.floor[Math.round(row + Math.sin(a) * r * FORE) * g.w + Math.round(col + Math.cos(a) * r)]
    low = Math.min(low, at)
    high = Math.max(high, at)
  }
  return high - low <= SITE.even
}

/* The best of a few places about her landing: the water of a tarn there would run toward her and pass by her. */
export function tarnSite(g: Relief, far: Float32Array, key: number, barred: Barred): TarnSite | null {
  const drain = new Drain(g)
  drain.step(Infinity)
  let best: TarnSite | null = null
  let most: number = SITE.toward
  for (let k = 0; k < SITE.draws; k++) {
    const a = hash(key + k, 501) * TAU
    const d = SITE.near + (SITE.far - SITE.near) * hash(key + k, 502)
    const r = SITE.r + SITE.more * hash(key + k, 503)
    const at = { col: Math.round(MIDDLE.col + Math.cos(a) * d), row: Math.round(MIDDLE.row + Math.sin(a) * d * FORE) }
    if (!isFit(g, far, at, r) || barred(at, r)) {
      continue
    }
    const way = wayFrom(drain, at)
    const out = way.findIndex((q) => between(q, at) > r)
    const runs = way.slice(out)
    const trail = awayFrom(at, runs)
    if (out < 0 || trail.length * DRAIN.side < SITE.long || trail.some((q) => barred(q, 0))) {
      continue
    }
    const by = runs.reduce((n, q) => Math.min(n, between(q, MIDDLE)), Infinity)
    const score = by < SITE.clear ? 0 : 1 - by / between(trail[0], MIDDLE) + 0.1 * hash(key + k, 504)
    if (score > most) {
      most = score
      best = { ...at, r, mouth: trail[0], trail }
    }
  }
  return best
}

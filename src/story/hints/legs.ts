import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { TURN } from '../land/way/way.constants'
import { apart } from '../village/lay/lie'
import type { Toward } from './cue'
import { LEGS } from './hints.constants'

/* A stretch that one key walks, and where it ends. */
export interface Leg {
  key: Toward
  end: Cell
}

/* Whether a leg can be walked from a place, with so much free ground on both sides of it. */
export type Clear = (at: Cell, leg: Leg, wide: number) => boolean

/* The key along the longer part of a way that goes by `x` across and `y` down. */
export const alongOf = (x: number, y: number): Toward => (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'a' : 'd') : y > 0 ? 's' : 'w')

const across = (a: Cell, b: Cell): number => b.col - a.col
const down = (a: Cell, b: Cell): number => (b.row - a.row) / FORE

/* How far it still is to the end of a leg along it, and how far beside it he is. */
export function left({ key, end }: Leg, at: Cell): { along: number; beside: number } {
  const [x, y] = [across(at, end), down(at, end)]
  return key === 'a' || key === 'd' ? { along: key === 'd' ? x : -x, beside: Math.abs(y) } : { along: key === 's' ? y : -y, beside: Math.abs(x) }
}

/* How far the key of a leg takes him before he runs into an edge, in half cells up to `most`. */
export function freeFor(clear: Clear, leg: Leg, at: Cell, most: number): number {
  const [x, y] = { a: [-0.5, 0], d: [0.5, 0], w: [0, -FORE / 2], s: [0, FORE / 2] }[leg.key]
  let by = 0
  while (by < most && clear(at, { ...leg, end: { col: at.col + x * (by + 1), row: at.row + y * (by + 1) } }, 0)) {
    by++
  }
  return by
}

/* To a place by one key, or by two with one turn: first by the key that is lit already, else the longer stretch first. Null where neither can be walked; no leg for what is as good as level. */
export function bend(clear: Clear, at: Cell, to: Cell, lit: Toward | null, wide = 0): Leg[] | null {
  const [x, y] = [across(at, to), down(at, to)]
  const flat: Leg = { key: x < 0 ? 'a' : 'd', end: { col: to.col, row: at.row } }
  const steep: Leg = { key: y < 0 ? 'w' : 's', end: { col: at.col, row: to.row } }
  const flatFirst = lit === flat.key || (lit !== steep.key && Math.abs(x) > Math.abs(y))
  const ways = Math.abs(x) < LEGS.level ? [Math.abs(y) < LEGS.level ? [] : [steep]] : Math.abs(y) < LEGS.level ? [[flat]] : [[flat, { ...steep, end: to }], [steep, { ...flat, end: to }]]
  const good = (legs: readonly Leg[]): boolean => legs.every((leg, k) => clear(k === 0 ? at : legs[k - 1].end, leg, wide))
  return (flatFirst ? ways : ways.reverse()).find(good) ?? null
}

/* The furthest of some places he can come to by one turn. */
function furthest(clear: Clear, at: Cell, places: readonly Cell[], lit: Toward | null): { k: number; legs: Leg[] } | null {
  for (const wide of LEGS.wide) {
    for (let k = places.length - 1; k >= 0; k--) {
      const legs = bend(clear, at, places[k], lit, wide)
      if (legs !== null) {
        return { k, legs }
      }
    }
  }
  return null
}

/* A short step by one key though it goes aslant: by the key of the longer part, unless an edge stops that one sooner. */
function aslant(clear: Clear, at: Cell, end: Cell): Leg {
  const [x, y] = [across(at, end), down(at, end)]
  const most = 2 * TURN.near
  const long: Leg = { key: alongOf(x, y), end }
  const short: Leg = { key: Math.abs(x) > Math.abs(y) ? alongOf(0, y) : alongOf(x, 0), end }
  return freeFor(clear, short, at, most) > freeFor(clear, long, at, most) ? short : long
}

const between = (a: Cell, b: Cell): Cell => ({ col: (a.col + b.col) / 2, row: (a.row + b.row) / 2 })

/* A way by its corners as the four keys walk it, with as few turns as may be; the first legs of it only, where it has many. */
export function legsOf(clear: Clear, from: Cell, corners: readonly Cell[], lit: Toward | null): Leg[] {
  const out: Leg[] = []
  let at = from
  let rest = corners
  while (rest.length > 0 && out.length < LEGS.most) {
    const key = out.at(-1)?.key ?? lit
    let next = furthest(clear, at, rest, key)
    rest = next === null ? rest : rest.slice(next.k + 1)
    /* Aslant between two edges: in steps, each half as long until it fits. */
    for (let to = rest[0]; next === null; to = between(at, to)) {
      const near = apart(at, to) < LEGS.step
      const legs = bend(clear, at, to, key, 0) ?? (near ? [aslant(clear, at, to)] : null)
      next = legs && { k: 0, legs }
      rest = near && to === rest[0] ? rest.slice(1) : rest
    }
    for (const leg of next.legs) {
      if (out.at(-1)?.key === leg.key) {
        out.pop()
      }
      out.push(leg)
      at = leg.end
    }
  }
  return out
}

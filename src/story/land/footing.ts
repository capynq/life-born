import { TAU } from '../base/math'
import type { Cell, Here } from './here'
import { FORE, MIDDLE, WET } from './ground/ground.constants'

const RIM = { side: 40, top: 60 }
const EVEN = 3
const FARTHEST = 170
const DEEPEST = 240

/* A little wide of the way that would just touch it. */
const PAST = 1.12

export type Blocked = (col: number, row: number) => boolean

/* Whether all her feet would stand on dry, even ground there. */
function even(here: Here, at: Cell, feet: readonly { x: number; y: number }[], blocked: Blocked): boolean {
  const g = here.ground
  if (g === null || at.col < RIM.side || at.row < RIM.top || at.col > g.w - RIM.side || at.row > g.h - RIM.side || here.wet(at.col, at.row) > 0 || blocked(at.col, at.row)) {
    return false
  }
  const h = here.height(at.col, at.row)
  return feet.every((f) => {
    const c = at.col + f.x
    const r = at.row + f.y * FORE
    return here.wet(c, r) === 0 && Math.abs(here.height(c, r) - h) <= EVEN
  })
}

/* The first place that will do on rings that widen about one, or null. */
function search(at: Cell, step: number, most: number, good: (c: Cell) => boolean): Cell | null {
  for (let d = 0; d < most; d += step) {
    const n = Math.max(1, d)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU
      const c = { col: at.col + Math.cos(a) * d, row: at.row + Math.sin(a) * d * FORE }
      if (good(c)) {
        return c
      }
    }
  }
  return null
}

/* The nearest place she can stand on. */
export const nearestEven = (here: Here, at: Cell, feet: readonly { x: number; y: number }[], blocked: Blocked): Cell => search(at, 3, FARTHEST, (c) => even(here, c, feet, blocked)) ?? { ...MIDDLE }

/* Where the sea is too deep to stand he goes to the nearest place that is not. */
export function nearestShallow(here: Here, at: Cell): Cell {
  const g = here.ground
  return g === null ? at : (search(at, 2, DEEPEST, ({ col, row }) => col > 6 && row > 20 && col < g.w - 7 && row < g.h - 7 && here.wet(col, row) < WET.deep) ?? at)
}

/* The nearest place about one that will do, as far as one sees. */
export const nearestOf = (at: Cell, most: number, good: (c: Cell) => boolean): Cell | null => search(at, 4, most, good)

/* Where to walk now on the way from a place to another so as not to run into a round thing of radius `r`: out of its shade first, then past its nearer side. */
export function pastRound(at: Cell, to: Cell, thing: Cell, r: number): Cell {
  const x = at.col - thing.col
  const y = (at.row - thing.row) / FORE
  const dx = to.col - at.col
  const dy = (to.row - at.row) / FORE
  const all = Math.hypot(dx, dy) || 1
  const along = -(x * dx + y * dy) / all
  const off = (x * dy - y * dx) / all
  if (along <= 0 || along >= all || Math.abs(off) >= r) {
    return to
  }
  const d = Math.hypot(x, y)
  if (d < r) {
    return { col: thing.col + (x / (d || 1)) * r * 1.3, row: thing.row + (y / (d || 1)) * r * 1.3 * FORE }
  }
  const side = off < 0 ? 1 : -1
  const turn = Math.atan2(-y, -x) + side * Math.asin(Math.min(1, r / d)) * PAST
  const go = Math.max(r, Math.sqrt(d * d - r * r))
  return { col: at.col + Math.cos(turn) * go, row: at.row + Math.sin(turn) * go * FORE }
}

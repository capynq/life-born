import { FORE, FRAME } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'

/* The bare ground a village is laid on: how high each cell is, and where water stands. */
export interface Lie {
  w: number
  h: number
  top: Int16Array
  wet: Uint8Array
  /* Where it stood before any river was made, if that is told. */
  own?: Uint8Array
  /* The ways of the rivers that were made here, from place to place. */
  banks?: readonly Cell[]
}

export const cellOf = (lie: Pick<Lie, 'w' | 'h'>, col: number, row: number): number => {
  const c = Math.round(col)
  const r = Math.round(row)
  return c < 0 || r < 0 || c >= lie.w || r >= lie.h ? -1 : r * lie.w + c
}

/* How long a way over the ground is, which is seen aslant, in cells of its width; and how far two places are from each other. */
export const lengthOf = (cols: number, rows: number): number => Math.hypot(cols, rows / FORE)
export const apart = (a: Cell, b: Cell): number => lengthOf(a.col - b.col, a.row - b.row)

export const offBy = (at: Cell, x: number, y: number): Cell => ({ col: at.col + x, row: at.row + y * FORE })

/* The same place as the ground's field counts it. */
export const xOf = (at: Cell): number => at.col - FRAME.ox
export const yOf = (at: Cell): number => (at.row - FRAME.oy) / FORE

/* Whether one can go straight from a place to another through water no deeper than `most`. */
export function footway(wetAt: (col: number, row: number) => number, a: Cell, b: Cell, most: number): boolean {
  const n = Math.max(1, Math.ceil(apart(a, b) / 4))
  for (let k = 0; k <= n; k++) {
    if (wetAt(a.col + ((b.col - a.col) * k) / n, a.row + ((b.row - a.row) * k) / n) > most) {
      return false
    }
  }
  return true
}

const RAYS = 12

/* Whether a round of ground is dry and near enough to level: on its rim and half way to it. */
export function isEven(lie: Lie, at: Cell, r: number, most: number): boolean {
  const mid = cellOf(lie, at.col, at.row)
  if (mid < 0 || lie.wet[mid] > 0) {
    return false
  }
  for (let k = 0; k < RAYS * 2; k++) {
    const a = (k / RAYS) * Math.PI * 2
    const d = k < RAYS ? r : r / 2
    const c = cellOf(lie, at.col + Math.cos(a) * d, at.row + Math.sin(a) * d * FORE)
    if (c < 0 || lie.wet[c] > 0 || Math.abs(lie.top[c] - lie.top[mid]) > most) {
      return false
    }
  }
  return true
}

/* The first place that will do on rings that widen about one, or null. */
export function ringSearch(at: Cell, step: number, most: number, good: (c: Cell) => boolean): Cell | null {
  for (let d = 0; d < most; d += step) {
    const n = Math.max(1, Math.round((d / step) * 5))
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + d
      const c = offBy(at, Math.cos(a) * d, Math.sin(a) * d)
      if (good(c)) {
        return c
      }
    }
  }
  return null
}

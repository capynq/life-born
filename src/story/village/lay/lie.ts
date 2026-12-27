import type { Field } from '../../../render/closer/land/field'
import type { Beyond } from '../../land/edge/beyond'
import { BEYOND } from '../../land/edge/edge.constants'
import { FORE, WET } from '../../land/ground/ground.constants'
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
  /* What lies over the end of this ground; without it there is deep water. */
  beyond?: Beyond
}

/* How high the ground is at a place, also over the end of the one that is made. */
export type Floor = (at: Cell) => number

export const cellOf = (lie: Pick<Lie, 'w' | 'h'>, col: number, row: number): number => {
  const c = Math.round(col)
  const r = Math.round(row)
  return c < 0 || r < 0 || c >= lie.w || r >= lie.h ? -1 : r * lie.w + c
}

/* Near the end of a ground the shore may lie beyond it, so it is asked there how deep the water is. */
const isRim = ({ w, h }: Lie, col: number, row: number): boolean => col < BEYOND.shore || row < BEYOND.shore || col >= w - BEYOND.shore || row >= h - BEYOND.shore

/* How deep one stands at a place, on this ground or over the end of it; `own`: as it was before any river was made. */
export function wetAt(lie: Lie, col: number, row: number, own = false): number {
  const c = cellOf(lie, col, row)
  if (c < 0) {
    return lie.beyond?.wet(col, row) ?? WET.deep
  }
  const wet = own ? (lie.own ?? lie.wet)[c] : lie.wet[c]
  return wet > 0 && lie.beyond !== undefined && isRim(lie, col, row) ? lie.beyond.wet(col, row) || wet : wet
}

/* Whether water stands there: sooner told than how deep it is. */
export function isWetAt(lie: Lie, col: number, row: number, own = false): boolean {
  const c = cellOf(lie, col, row)
  if (c < 0) {
    return lie.beyond?.isWater(col, row) ?? true
  }
  return (own ? (lie.own ?? lie.wet)[c] : lie.wet[c]) > 0
}

/* How high the ground is there. */
export function topAt(lie: Lie, col: number, row: number): number {
  const c = cellOf(lie, col, row)
  return c < 0 ? (lie.beyond?.top(col, row) ?? 0) : lie.top[c]
}

/* How long a way over the ground is, which is seen aslant, in cells of its width; and how far two places are from each other. */
export const lengthOf = (cols: number, rows: number): number => Math.hypot(cols, rows / FORE)
export const apart = (a: Cell, b: Cell): number => lengthOf(a.col - b.col, a.row - b.row)

export const offBy = (at: Cell, x: number, y: number): Cell => ({ col: at.col + x, row: at.row + y * FORE })

/* The same place as the ground's field counts it. */
export const xOf = ({ frame }: Field, at: Cell): number => at.col - frame.ox
export const yOf = ({ frame }: Field, at: Cell): number => (at.row - frame.oy) / FORE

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
  if (isWetAt(lie, at.col, at.row)) {
    return false
  }
  const mid = topAt(lie, at.col, at.row)
  for (let k = 0; k < RAYS * 2; k++) {
    const a = (k / RAYS) * Math.PI * 2
    const d = k < RAYS ? r : r / 2
    const [col, row] = [at.col + Math.cos(a) * d, at.row + Math.sin(a) * d * FORE]
    if (isWetAt(lie, col, row) || Math.abs(topAt(lie, col, row) - mid) > most) {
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

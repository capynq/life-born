import type { Cell } from '../../land/here'
import type { Plot } from '../village'
import { offBy } from './lie'

/* The place `a` along a piece of tilled land and `b` across it. */
export const onPlot = (p: Plot, a: number, b: number): Cell => offBy(p, Math.cos(p.turn) * a - Math.sin(p.turn) * b, Math.sin(p.turn) * a + Math.cos(p.turn) * b)

/* Whether a place lies at least `r` outside a piece of tilled land. */
export function clearOf(p: Plot, at: Cell, r: number): boolean {
  const x = at.col - p.col
  const y = (at.row - p.row) / (offBy(p, 0, 1).row - p.row)
  const a = Math.abs(x * Math.cos(p.turn) + y * Math.sin(p.turn))
  const b = Math.abs(-x * Math.sin(p.turn) + y * Math.cos(p.turn))
  return a > p.long + r || b > p.wide + r
}

/* Where one coming from a place steps onto a piece of tilled land. */
export function edgeOf(p: Plot, from: Cell): Cell {
  for (let k = 0; k < 1; k += 0.02) {
    const at = { col: p.col + (from.col - p.col) * k, row: p.row + (from.row - p.row) * k }
    if (clearOf(p, at, 0)) {
      return at
    }
  }
  return from
}

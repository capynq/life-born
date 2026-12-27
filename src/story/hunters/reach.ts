import type { Ground } from '../land/ground/ground'
import { WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { REACH } from './hunters.constants'

/* All ground one can come to from a place on dry feet, in squares of some cells: deep water is between it and the rest. */
export function reachFrom(here: Here, { w, rows }: Ground, from: Cell): (at: Cell) => boolean {
  const { square } = REACH
  const [n, m] = [Math.ceil(w / square), Math.ceil(rows / square)]
  const seen = new Uint8Array(n * m)
  const of = ({ col, row }: Cell): number => Math.floor(row / square) * n + Math.floor(col / square)
  const open: number[] = [of(from)]
  seen[open[0]] = 1
  while (open.length > 0) {
    const k = open.pop() ?? 0
    const [i, j] = [k % n, Math.floor(k / n)]
    for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
      const next = b * n + a
      if (a >= 0 && b >= 0 && a < n && b < m && seen[next] === 0 && here.wet((a + 0.5) * square, (b + 0.5) * square) <= WET.shallow) {
        seen[next] = 1
        open.push(next)
      }
    }
  }
  return (at) => seen[of(at)] === 1
}

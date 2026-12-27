import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { PICTURES } from '../dash/answer/answer.constants'
import { INK, SIGNS } from '../hints/hints.constants'
import { rowsAt } from '../hints/keycap'
import { EMBLEMS, type Small } from './wish.constants'

export const rowsOf = (k: Small): { rows: readonly string[]; c: RGB } => ('of' in k ? PICTURES[k.of] : 'sign' in k ? SIGNS[k.sign] : EMBLEMS[k.own])

/* A small still picture about its middle, with its shadow. */
export function emblem(p: Screen, k: Small, x: number, y: number, a: number): void {
  const { rows, c } = rowsOf(k)
  const [i, j] = [Math.round(x - rows[0].length / 2), Math.round(y - rows.length / 2)]
  rowsAt(p, rows, i + 1, j + 1, INK.dark, a * 0.85)
  rowsAt(p, rows, i, j, c, a)
}

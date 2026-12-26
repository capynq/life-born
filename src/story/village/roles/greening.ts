import { MAT_AT } from '../../../render/closer/light/lut'
import { hash } from '../../base/math'
import type { Ground } from '../../land/ground/ground'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { overHouse } from '../homes'
import { apart } from '../lay/lie'
import { clearOf } from '../lay/plot'
import type { Hamlet, Plot } from '../village'
import { DRY, FRESH, GREENS } from './roles.constants'

const REST = (1 << MAT_AT) - 1

/* What a material becomes where it is watered; itself where nothing grows. */
function greenOf(mat: number, field: boolean, n: number): number {
  const all = field ? GREENS[mat] : DRY.includes(mat) ? FRESH : undefined
  return all === undefined ? mat : all[Math.floor(n * all.length)]
}

/* The land about a place turns green between two distances from it, on the field he waters or, where they have none, on bare land. What stands on it, the painted stone above all, stays as it is. It is the ground's own picture that changes: what is laid there next is green. */
export function greened(g: Ground, hamlet: Hamlet, { at, plot }: { at: Cell; plot: Plot | null }, from: number, to: number): void {
  const c0 = Math.max(0, Math.floor(at.col - to))
  const c1 = Math.min(g.w - 1, Math.ceil(at.col + to))
  const high = g.floor[Math.round(at.row) * g.w + Math.round(at.col)] ?? 0
  const deep = to * FORE + 10
  const r0 = Math.max(0, Math.floor(at.row - high - deep))
  const r1 = Math.min(g.h - 1, Math.ceil(at.row - high + deep))
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const o = row * g.w + col
      const c = g.cell[o]
      const on = { col: c % g.w, row: Math.floor(c / g.w) }
      const n = hash(on.col, on.row + 7)
      const far = apart(on, at) + n * 5
      if (far >= from && far < to && g.wet[c] === 0 && (plot === null || !clearOf(plot, on, 0)) && !overHouse([hamlet], on)) {
        g.tones[o] = (greenOf(g.tones[o] >>> MAT_AT, plot !== null, hash(on.col + 3, on.row)) << MAT_AT) | (g.tones[o] & REST)
      }
    }
  }
}

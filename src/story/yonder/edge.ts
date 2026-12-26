import { TAU } from '../base/math'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { EDGE_SEEN } from './yonder.constants'

/* Where one cannot stand: the cleft, and the deep sea. */
export const isOut = (here: Here, { col, row }: Cell): boolean => here.lost(col, row) || here.wet(col, row) >= WET.deep

/* Where he stands at an edge with firm ground beyond it, too far for a step and near enough for a leap of `reach` cells: which way that lies, of several the one nearest to a single key; null at no such edge. */
export function overEdge(here: Here, at: Cell, reach: number): number | null {
  const ways = Array.from({ length: EDGE_SEEN.ways }, (_, k) => (k / EDGE_SEEN.ways) * TAU).filter((way) => leapsOver(here, at, reach, way))
  const slant = (way: number): number => Math.abs(Math.sin(way * 2))
  return ways.reduce<number | null>((best, way) => (best === null || slant(way) < slant(best) - 1e-6 ? way : best), null)
}

function leapsOver(here: Here, at: Cell, reach: number, way: number): boolean {
  const { near, step, least } = EDGE_SEEN
  const on = (d: number): Cell => ({ col: at.col + Math.cos(way) * d, row: at.row + Math.sin(way) * d * FORE })
  let out = 0
  for (let d = step; d <= reach; d += step) {
    const firm = !isOut(here, on(d))
    if (out === 0 && d > near) {
      return false
    }
    if (firm && out >= least) {
      return true
    }
    out = firm ? 0 : out + step
  }
  return false
}

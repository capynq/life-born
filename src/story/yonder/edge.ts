import { TAU } from '../base/math'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { EDGE_SEEN } from './yonder.constants'

/* Where one cannot stand: the cleft, and the deep sea. */
export const isOut = (here: Here, { col, row }: Cell): boolean => here.lost(col, row) || here.wet(col, row) >= WET.deep

/* Whether he stands at an edge with firm ground beyond it, too far for a step and near enough for a leap of `reach` cells. */
export function atEdge(here: Here, at: Cell, reach: number): boolean {
  const { ways, near, step, least } = EDGE_SEEN
  for (let k = 0; k < ways; k++) {
    const way = (k / ways) * TAU
    const on = (d: number): Cell => ({ col: at.col + Math.cos(way) * d, row: at.row + Math.sin(way) * d * FORE })
    let out = 0
    for (let d = step; d <= reach; d += step) {
      const firm = !isOut(here, on(d))
      if (out === 0 && d > near) {
        break
      }
      if (firm && out >= least) {
        return true
      }
      out = firm ? 0 : out + step
    }
  }
  return false
}

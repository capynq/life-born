import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { CUT } from '../river.constants'
import { raggedAt } from './bank'

/* How high the cells of a ground lie. */
export interface Heights {
  w: number
  rows: number
  floor: ArrayLike<number>
}

/* A box of cells, both ends in it, how deep it was cut, and whether that changed anything. */
export interface Box {
  left: number
  right: number
  from: number
  to: number
  deep: number
  changed: boolean
}

/* A place of a way, the one a little before it, how low the bed is there and how wide. */
export interface Reach {
  at: Cell
  back: Cell
  low: number
  r: number
}

/* Every cell so near a place, with how far off it is; those behind it lie by an earlier place of the way, whose bed is higher. */
function about({ w, rows }: Heights, { at, back }: Reach, wide: number, each: (o: number, d: number) => void): Box {
  const col = Math.round(at.col)
  const row = Math.round(at.row)
  const x = at.col - back.col
  const y = (at.row - back.row) / FORE ** 2
  const box = { left: Math.max(1, Math.floor(col - wide)), right: Math.min(w - 2, Math.ceil(col + wide)), from: Math.max(1, Math.floor(row - wide * FORE)), to: Math.min(rows - 2, Math.ceil(row + wide * FORE)), deep: 0, changed: false }
  for (let j = box.from; j <= box.to; j++) {
    for (let i = box.left; i <= box.right; i++) {
      const d = Math.hypot(i - col, (j - row) / FORE)
      if (d < wide && (i - col) * x + (j - row) * y >= 0) {
        each(j * w + i, d)
      }
    }
  }
  return box
}

/* Water never climbs: where the ground stands higher than `low` within `r` cells of its way, the bed is cut down to that, and the banks slope up from there. Gives the piece of ground it looked at. */
export function cutAt(g: Heights, to: Reach, lower: (o: number, high: number) => void): Box {
  const { w, floor } = g
  const { low, r } = to
  let deep = 0
  const box = about(g, to, r, (o) => (deep = Math.max(deep, floor[o] - low)))
  if (deep < CUT.from) {
    return box
  }
  let changed = false
  const cut = about(g, to, r + Math.min(CUT.wide, (deep + CUT.over) / CUT.steep), (o, d) => {
    const high = Math.round(low + Math.max(0, d - r) * CUT.steep * (0.7 + 0.6 * raggedAt(o, w)))
    if (high < floor[o]) {
      lower(o, high)
      changed = true
    }
  })
  return { ...cut, deep, changed }
}

/* Every cell by a place of a way where a lake lay (`lay` is 0 there) and the ground it left is lower than the bed, with how far within the bank: the river's water stands in it. */
export function notchesAt({ w, rows, floor }: Heights, { at, low, r }: Omit<Reach, 'back'>, lay: Uint8Array, fill: (o: number, d: number) => void): void {
  for (let j = Math.max(1, Math.floor(at.row - r * FORE)); j <= Math.min(rows - 2, Math.ceil(at.row + r * FORE)); j++) {
    for (let i = Math.max(1, Math.floor(at.col - r)); i <= Math.min(w - 2, Math.ceil(at.col + r)); i++) {
      const d = Math.hypot(i - Math.round(at.col), (j - Math.round(at.row)) / FORE)
      if (d < r && lay[j * w + i] === 0 && floor[j * w + i] < low) {
        fill(j * w + i, r - d)
      }
    }
  }
}

import type { Rooted } from '../../village/village'
import type { Ground } from '../ground/ground'
import type { Cell } from '../here'

/* A place of one ground as it is called on another that lies `by` from it. */
export const moved = <T extends Cell>(at: T, by: Cell): T => ({ ...at, col: at.col - by.col, row: at.row - by.row })

const movedIf = <T extends Cell>(at: T | null, by: Cell): T | null => (at === null ? null : moved(at, by))

/* A village on another ground, all that is its own at the same place of the world. */
export function rootedBy({ id, hearth, keepsakes, stands, plots }: Rooted, by: Cell): Rooted {
  return {
    id, hearth: moved(hearth, by),
    ...(keepsakes === undefined ? {} : { keepsakes: { ...keepsakes, well: movedIf(keepsakes.well, by), garden: movedIf(keepsakes.garden, by), forge: movedIf(keepsakes.forge, by) } }),
    ...(stands === undefined ? {} : { stands: stands.map((k) => movedIf(k, by)) }),
    ...(plots === undefined ? {} : { plots: plots.map((k) => moved(k, by)) }),
  }
}

/* The part of the picture that lies on both grounds, as it was last laid on the first. */
export function carryInk(from: Ground, to: Ground, by: Cell): void {
  const [left, right] = [Math.max(0, by.col), Math.min(from.w, from.w + by.col)]
  for (let row = Math.max(0, by.row); row < Math.min(from.h, from.h + by.row); row++) {
    to.ink.set(from.ink.subarray(row * from.w + left, row * from.w + right), (row - by.row) * to.w + left - by.col)
  }
}

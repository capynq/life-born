import type { Sheet } from '../globes/globeClient'
import type { Needs } from '../flight/needs'
import type { Puffs } from '../land/craft/puffs'
import type { Shuttle } from '../land/craft/shuttle'
import { FORE } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import type { Tracks } from '../land/view/tracks'
import type { Finds } from './finds'
import type { Yard } from './yard/yard'

/* What the hands work with. */
export interface Bench {
  here: Here
  pilot: Pilot
  ship: Shuttle
  needs: Needs
  puffs: Puffs
  tracks: Tracks
  finds: Finds
  yard: Yard
  /* The old ship's world as small as a lens, null until it was seen. */
  oldWorld(): Sheet | null
  /* Whether the water at a place has life in it; null where there is none to scoop. */
  water(at: Cell): 'water' | 'green' | null
  /* Living water runs out here. */
  sow(at: Cell): void
}

/* The way between two places over the ground, in cells of its width. */
export const apart = (a: Cell, b: Cell): number => Math.hypot(a.col - b.col, (a.row - b.row) / FORE)

/* The row of the ground's picture where a place is seen. The hands work in that picture: a column, and such a row. */
export const seenAt = (here: Here, { col, row }: Cell): number => row - here.height(col, row)

/* The place of the ground under a cell of its picture. */
export const groundAt = (here: Here, x: number, y: number): Cell => here.under(here.x(x), here.flat(y))

import type { Gear } from '../gear/gear'
import type { Sheet } from '../globes/globeClient'
import type { Needs } from '../flight/needs'
import type { Puffs } from '../land/craft/puffs'
import type { Shuttle } from '../land/craft/shuttle'
import type { Cell, Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import type { Tracks } from '../land/view/tracks'
import type { Limb } from '../grow/grown'
import type { Finds } from './finds'
import type { Item } from './things/load'
import type { Yard } from './yard/yard'

export interface Met {
  /* `fallen`: above 0 while he lies knocked over. */
  at: Cell & { readonly fallen?: number }
  near: number
}

/* Those who live here, as far as his hands have to do with them. */
export interface Neighbours {
  /* One of them at a place of the ground's picture, and how near he lets one come. */
  at(x: number, y: number): Met | null
  /* The same, if he handed them something they still keep; and he asks for it. */
  owed(x: number, y: number): Met | null
  ask(at: Cell): void
  /* The one who waits for what he holds. */
  owedBy(from: Cell): Met | null
  waiting(): Met | null
  /* He holds it out to the one who waits for it. Whether it was taken; null when there is no one to take or refuse it. */
  take(item: Item, pilot: Cell, from: { x: number; y: number }): boolean | null
  /* What is on its way from his hands to theirs. */
  flying(): Item[]
  /* What he holds out to one of them is not for them. */
  refuse(at: Cell): void
  /* Whether a place lies where they live. */
  among(at: Cell): boolean
  /* Whether one of them stands within reach of a place. */
  beside(at: Cell): boolean
}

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
  /* The world where the piece for a part lies, as small as that piece; null until it was seen. */
  worldOf(limb: Limb): Sheet | null
  /* Whether the water at a place has life in it; null where there is none to scoop. */
  water(at: Cell): 'water' | 'green' | null
  folk: Neighbours
  /* What he wears; without it what he began with. */
  gear?: Gear
  /* Living water runs out here. */
  sow(at: Cell): void
}

/* The row of the ground's picture where a place is seen. The hands work in that picture: a column, and such a row. */
export const seenAt = (here: Here, { col, row }: Cell): number => row - here.height(col, row)

/* The place of the ground under a cell of its picture. */
export const groundAt = (here: Here, x: number, y: number): Cell => here.under(here.x(x), here.flat(y))

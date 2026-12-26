import type { Item } from '../../hands/things/load'
import type { Tally } from '../gifts'
import type { Kept } from '../roles/role'
import { WARMTH } from './meet.constants'

/* What a village keeps of him: how far it trusts him, and what he gave to whom since he last slept. */
export interface Memory {
  trust: number
  /* What standing quietly by has won of that. */
  calm: number
  readonly kept: Kept[]
  /* How often they have thanked him since then: once for each thing they have of him, however often it goes to and fro. */
  readonly thanks: Tally
  /* What one of them has fetched for him and not laid before him yet. */
  jar: Item | null
}

/* One of whom some have something is not a stranger. */
export const memoryOf = (kept: Kept[], thanks: Tally): Memory => ({ trust: Math.min(1, kept.length * WARMTH.gift), calm: 0, kept, thanks, jar: null })

/* Whether they still have something to bring him in return. */
export const owesThanks = ({ kept, thanks, jar }: Memory): boolean => jar !== null || kept.length > thanks.brought

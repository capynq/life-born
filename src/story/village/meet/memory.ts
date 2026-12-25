import type { Item } from '../../hands/things/load'
import type { Cell } from '../../land/here'
import type { Hamlet } from '../village'
import { offBy } from '../lay/lie'
import { GIFT, SHELF } from './meet.constants'

/* What a village keeps of him: how far it trusts him, and what he gave, by its fire. */
export interface Memory {
  trust: number
  /* What standing quietly by has won of that. */
  calm: number
  kept: Item[]
}

export const noMemory = (): Memory => ({ trust: 0, calm: 0, kept: [] })

/* Where the nth thing lies by the fire. */
export function shelfOf({ hearth }: Hamlet, n: number): Cell {
  const a = SHELF.from + (n % GIFT.kept) * SHELF.step
  return offBy(hearth, Math.cos(a) * SHELF.off, Math.sin(a) * SHELF.off)
}

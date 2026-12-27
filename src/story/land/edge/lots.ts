import { apart } from '../../village/lay/lie'
import type { Rooted } from '../../village/village'
import { longOf, type Held } from '../../river/keep/course'
import { seepOf } from '../../river/keep/trail'
import { WATER_REACH } from '../../village/village.constants'
import { ISLETS } from '../../yonder/yonder.constants'
import type { Ground } from '../ground/ground'
import type { Cell } from '../here'
import type { Sight } from './onward'

/* Whether something so large may not lie there. */
export type Barred = (at: Cell, r: number) => boolean

const TRAIL = { every: 16 } as const

/* What lies on one ground only, and how far it reaches. */
export interface Lot extends Cell {
  r: number
}

/* The lake as far round as its stone lies, and a place on every stretch of what seeps from it. */
function lakeLots({ col, row, mouth, trail }: Held): Lot[] {
  const seeps = seepOf(longOf(trail)).way.filter((_, k) => k % TRAIL.every === 0)
  return [{ col, row, r: Math.hypot(mouth.col - col, mouth.row - row) + TRAIL.every }, ...seeps.map((k) => ({ ...k, r: TRAIL.every }))]
}

export const lotsOf = ({ isles = [], lake }: Pick<Ground, 'isles' | 'lake'>): Lot[] => [...isles.map(({ col, row }) => ({ col, row, r: ISLETS.r * 2 })), ...(lake === undefined ? [] : lakeLots(lake))]

/* Whether a picture has any of them in it. */
export const showsLot = (lots: readonly Lot[], { col, row, halfCols, halfRows }: Sight): boolean => lots.some((k) => Math.abs(k.col - col) < halfCols + k.r && Math.abs(k.row - row) < halfRows + k.r)

/* What a ground holds by lot, islets and a lake, gives way to the villages she knew before she ever came to it: about them all is as she saw it from the ground beside. */
export const barredBy = (homes: readonly Rooted[]): Barred => (at, r) => homes.some(({ hearth }) => apart(hearth, at) < WATER_REACH + r)

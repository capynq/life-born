import { M } from '../mats.constants'

/* A town with an enemy before it (LB-133, LB-149): lengths in ground units, times in seconds, heights in picture pixels. */

/* Houses on fire: the fewest, one more for each part of devastation, the most. */
export const BURN = { least: 3, per: 0.2, most: 6 } as const
/* The smoke of a burning house: puffs, how high it climbs, how far the wind takes it, how wide it grows, and how long one puff's way is. */
export const PYRE = { puffs: 26, up: 78, drift: 66, wide: 6.6, life: 11 } as const
export const FLAMES = 15
/* Steps of a flame in a second: slow enough not to flash. */
export const FLICKER = 2.6

/* The enemy's camp: tents, how far before the last houses it lies, how wide and deep, and how far it keeps from the picture's edge. */
export const CAMP = { tents: 13, before: 30, wide: 62, deep: 22, edge: 16 } as const
export const WATCHES = 3
/* The line between the camp and the town: how many stand in it, how far apart, and how far before the camp. */
export const LINE = { men: 34, step: 3.4, before: 17, sway: 0.7 } as const
/* What is thrown at the town: seconds between two, seconds in the air, and how high it goes. */
export const SHOT = { every: 3.4, flies: 1.5, high: 34 } as const

/* Ground no camp is pitched on. */
export const NO_CAMP: ReadonlySet<number> = new Set([M.deep, M.sea, M.shallow, M.river])

import type { RGB } from '../../base/math'

/* A rock's own form: how flat it is pressed, the waves of its edge (how many go round, how high, their turn), and how many bearings are held. */
export const FLAT = 0.78
export const WAVES = [[2, 0.045, 1], [3, 0.05, 2.3], [5, 0.03, 1.7], [11, 0.013, 1], [23, 0.006, 3]] as const
export const STEPS = 2048

/* Its stone: into how many flat pieces it is broken, and where smaller ones struck it. */
export const FACES = 26
export const PITS = { few: 26, least: 0.018, more: 0.13 } as const
/* The sheets of a seam: how far to the side of the first each runs, where along it it begins, how long and how thick it is. */
export const SHEETS = [{ side: 0, from: 0, long: 1, wide: 1 }, { side: 11, from: 0.2, long: 0.62, wide: 0.6 }, { side: -9, from: 0.36, long: 0.8, wide: 0.7 }, { side: 21, from: 0.55, long: 0.5, wide: 0.5 }, { side: -22, from: 0.14, long: 0.34, wide: 0.45 }] as const
/* So many cells between two looks at the clock. */
export const AT_ONCE = 900

/* So many inks a rock has: steps of its star's light, of the gas behind, and of its own stone. */
export const INKS = { lit: 9, back: 3, stones: 12 } as const
/* What the gas throws on the side that lies away from the star, and what is left where nothing falls. */
export const VIOLET: RGB = [58, 50, 104]
export const REST: RGB = [15, 14, 28]
/* The stone a piece of ore is set in. */
export const STONE: RGB = [96, 78, 78]

/* The rim of a lump is looked at in so many places. */
export const FINE = 720

/* The sky: a point of light stands out from what is round it by so much; what is brighter than its surroundings by more than `over` is not smeared into them; the gas is dithered over `tile` cells, their mean is without it. */
export const SKY = { stands: 20, over: 6, tile: 4 } as const

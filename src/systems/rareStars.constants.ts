import { GAME_MASS_PER_SUN } from './star'

/* Below this no hydrogen burns: the body is a brown dwarf. */
export const HYDROGEN_LIMIT = 0.075 * GAME_MASS_PER_SUN

/* A heavy star fed until it spins this near to breaking up throws a disc of gas off its middle: from the first share it shows, at the second in full. */
export const SPIN_DISC = { least: 2.3 * GAME_MASS_PER_SUN, from: 0.65, full: 0.85 } as const

/* A carbon giant, near the end of its fuel: too light a star never dredges its carbon up (the fewer its metals, the lighter it may be) and too heavy a one burns it. The last share of its fuel over which its soot thickens. */
export const SOOT = { least: 1.5, perMetal: 0.3, lightest: 1.2, heaviest: 1.8, most: 4, from: 0.965, full: 0.985, leastMetals: 0.01 } as const

/* A world struck by something huge throws up dust round its sun: which bit of a hit says so (its lowest three say which world, of eight that can be struck), how long it lasts (game seconds), and from when it thins. */
export const IMPACT_DUST = { lasts: 20, thinsFrom: 8, killBit: 8, perBin: 16 } as const

/* A star flung out piles the gas up before it: it is taken for a runaway among the fastest tenth of its galaxy and let go below the second share, its bow at full at the third. None is below 30 km/s through its gas (1.7 in the game's units, 17.6 km/s each), and up to the second speed the bow thins. */
export const BOW = { on: 0.9, off: 0.82, full: 0.98, from: 1.7, fast: 3.4 } as const

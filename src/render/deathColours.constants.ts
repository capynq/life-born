import type { DeathShape } from './deathShape'
import { C } from './palette'

/* The gas of dead stars (LB-138): ramps of the game's palette, dark to bright. A settled cloud is drawn in the first four steps, the last is for the lively shell; and tests/cloud-variety.test.ts keeps those off the inks of the peoples: `SHY` gases come close to a coast's ink, so they only ever fill a cloud between walls of another, never the open ball of a white dwarf's blast. */
export const GAS = {
  red: [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow],
  deepRed: [C.crust, C.maroon, C.starDeepRed, C.ember, C.peach],
  copper: [C.maroon, C.rust, C.ember, C.peach, C.sand],
  gold: [C.crust, C.rust, C.ochre, C.desert, C.starPale],
  teal: [C.indigo, C.teal, C.tundra, C.glacier, C.white],
  sea: [C.taiga, C.teal, C.tundra, C.desert, C.starPale],
  blue: [C.oceanDeep, C.oceanMid, C.ocean, C.starBlue, C.starWhiteBlue],
  pale: [C.crust, C.darkRock, C.rock, C.mist, C.white],
  rose: [C.plum, C.violet, C.ember, C.peach, C.sand],
  violet: [C.plum, C.plum, C.violet, C.violet, C.mist],
} as const satisfies Record<string, readonly number[]>

export type Gas = keyof typeof GAS
export const SHY: readonly Gas[] = ['teal', 'sea']

/* Walls and threads, what fills them, and the third gas of rims, knots and belts. */
export type Trio = readonly [Gas, Gas, Gas]

/* What each kind can be, from the lightest stars to the heaviest: heavy ones burn hotter, and their gas is bluer. */
export const TRIOS: Record<DeathShape, readonly Trio[]> = {
  neutron: [['red', 'teal', 'gold'], ['copper', 'sea', 'pale'], ['gold', 'blue', 'red'], ['rose', 'blue', 'pale'], ['pale', 'violet', 'copper']],
  hole: [['copper', 'deepRed', 'pale'], ['deepRed', 'pale', 'violet'], ['violet', 'blue', 'pale'], ['pale', 'deepRed', 'red'], ['blue', 'violet', 'pale']],
  ia: [['copper', 'gold', 'pale'], ['gold', 'blue', 'pale'], ['pale', 'deepRed', 'red'], ['blue', 'rose', 'gold'], ['rose', 'violet', 'pale']],
  ring: [['red', 'teal', 'gold'], ['gold', 'blue', 'pale'], ['copper', 'sea', 'pale'], ['rose', 'violet', 'pale'], ['deepRed', 'pale', 'gold']],
  lobes: [['copper', 'teal', 'gold'], ['red', 'blue', 'pale'], ['rose', 'violet', 'pale'], ['gold', 'violet', 'pale'], ['pale', 'teal', 'copper']],
  hourglass: [['copper', 'sea', 'gold'], ['gold', 'deepRed', 'pale'], ['red', 'pale', 'gold'], ['rose', 'blue', 'pale'], ['pale', 'blue', 'red']],
  eye: [['gold', 'teal', 'copper'], ['red', 'sea', 'pale'], ['copper', 'blue', 'gold'], ['rose', 'teal', 'pale'], ['pale', 'violet', 'gold']],
}

/* The masses of the stars that end so, from the light end to the heavy one. */
export const MASSES: Record<DeathShape, readonly [number, number]> = { neutron: [35, 60], hole: [60, 130], ia: [2, 8], ring: [1, 35], lobes: [1, 35], hourglass: [1, 35], eye: [1, 35] }
/* A star at one end of its range takes that end's colours this many times more readily than chance would. */
export const LEAN = 1.6
/* Room for the trios of a kind in the numbers that tell them apart. */
export const TRIO_ROOM = 16
export const COLOUR_SALT = 0x636f
/* The haze round a cloud is its own gas at this step, as light. */
export const HAZE_STEP = 2

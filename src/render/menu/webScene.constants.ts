import { C } from '../palette'

export const WEB = {
  seed: 90210,
  knots: 130,
  /* Threads go from each knot to its nearest ones; gas points a thread, and how loosely they lie about it. */
  threads: 3,
  pointsPerThread: 130,
  loose: 0.017,
  galaxies: 120,
  starsPerGalaxy: 60,
} as const

/* The slow turn in turns a second, the look from above, and how near the eye stands. */
export const WEB_TURN = { rest: 0.011, wake: 0.034, pitch: 0.42, eye: 3.1, size: 0.86, least: 270, grow: 0.5 } as const
export const WEB_INKS: readonly number[] = [C.void, C.abyss, C.deep, C.navy, C.indigo, C.teal, C.cyan, C.ice, C.white]
export const WEB_LIGHT = { gain: 1.1, wake: 0.7, full: 114, most: 0.68, glowFrom: 0.375, glow: 0.12 } as const
/* Fallen together the gas is so dense that it burns white, `full` and `most` by then; it is gone into the point between these shares of the fall, before its cells show as squares. */
export const WEB_FALL = { full: 5200, most: 1, fades: 0.72, gone: 0.93 } as const
export const GALAXY_INKS = {
  core: [C.starPale, C.starYellow, C.starPale, C.white],
  arm: [C.starBlue, C.ice, C.starWhiteBlue, C.haze],
  rim: [C.steel, C.cyan, C.steel, C.violet],
} as const
export const GALAXY_GLOW = { core: 0.55, arm: 0.1 } as const

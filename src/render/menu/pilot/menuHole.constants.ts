import { C } from '../../palette'

/* The great hole on the Story card. Radii of the disc are in M, of which the shadow is 3 sqrt 3. */
export const DISC = { inner: 5.5, outer: 28, rows: 256, turn: 1024, inclination: 1.44, tilt: -0.2 } as const

/* The gas is drawn out along its way round in ever finer threads, all wound inward. */
export const GAS_NETS = [
  { rows: 9, turns: 4, wind: 0.55, share: 0.8 },
  { rows: 26, turns: 7, wind: 0.42, share: 0.75 },
  { rows: 62, turns: 13, wind: 0.36, share: 0.55 },
  { rows: 120, turns: 34, wind: 0.36, share: 0.3 },
] as const

/* Two pictures of the gas, half a cycle apart, melt into each other, so that it never winds itself up. */
export const GAS_CYCLE_S = 16
export const GAS_RATE = 0.075

export const FIRE: readonly number[] = [C.plum, C.maroon, C.starDeepRed, C.rust, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white]
/* What waking adds to the light of the gas, and how light turns to glow. */
export const FIRE_WAKE = 0.1
export const FIRE_REST = -0.06
export const FIRE_GLOW = { from: 0.5, gain: 0.55 } as const
export const RING_GLOW = 0.16

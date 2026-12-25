import { C } from '../../palette'

export type ShipRamp = readonly [number, number, number, number, number]

/* The pilot's ship: a glass nose, one good engine pod and one mended with what was at hand. */
export const SHIP_RAMPS = {
  shell: [C.slate, C.steel, C.haze, C.mist, C.white],
  pod: [C.navy, C.slate, C.steel, C.haze, C.mist],
  rust: [C.maroon, C.rust, C.ember, C.peach, C.starYellow],
  glass: [C.oceanDeep, C.teal, C.cyan, C.ice, C.white],
  dark: [C.abyss, C.deep, C.navy, C.slate, C.steel],
} as const satisfies Record<string, ShipRamp>

export const NOZZLES = [
  { u: -0.78, v: -0.62, k: 0.75 },
  { u: -0.86, v: 0, k: 1.15 },
  { u: -0.74, v: 0.62, k: 0.55 },
] as const

export const FLAME_INKS: readonly number[] = [C.white, C.starPale, C.starYellow, C.starOrange, C.starRed]
export const CABIN_GLOW = 0.5
export const FLAME_GLOW = 0.35

import { C } from '../../palette'

/* The hole's shadow and its place, in shares of the card's height and width from the middle; under the `least` art pixels it is gone. */
export const HOLE_AT = { shadow: 0.3, x: 0.15, y: -0.17, least: 3 } as const
export const SHIP_AT = { x: 0.2, y: 0.31, length: 0.125, shortest: 15, longest: 27 } as const
export const SHIP_HEADING = -0.16
/* A slow float about her place, in art pixels and seconds. */
export const SHIP_SWAY = { x: 9, y: 4, turn: 0.07, periodS: 23, ahead: 12 } as const
export const SHIP_BURN = { rest: 0.22, wake: 1 } as const
export const PILOT_SKY_SEED = 7341
export const PILOT_GAS = { seed: 311, inks: [C.void, C.abyss, C.deep, C.navy], from: 0.48, gain: 2.2 } as const
/* Specks near her, passing by: how many, and how fast in art pixels a second. */
export const MOTES = { count: 46, speed: [5, 22], wake: 2.4, inks: [C.navy, C.slate, C.steel, C.haze] } as const

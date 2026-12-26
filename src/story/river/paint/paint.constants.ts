import type { RGB } from '../../base/math'

export const FOAM: RGB = [236, 248, 252]
export const GLEAM: RGB = [190, 232, 244]

/* A gleam to so many cells of a stream, how fast it goes on even ground, how long it is, how far beside the middle, and how far out of the picture it is still drawn. */
export const GLEAMS = { every: 3.2, pace: 30, long: 4, side: 2.6, rim: 8 } as const

/* Foam before a stream's head: how wide it is and how much wider with its speed, how many balls of it, how long each lives and how large it is. */
export const FOAMS = { r: 2.4, by: 26, many: 22, lasts: 0.7, ball: 1.1 } as const

/* The stone that holds a lake back, from dark to light, and one of ice. */
export const STONE_INK: readonly RGB[] = [[92, 78, 84], [124, 106, 106], [160, 140, 132], [196, 178, 162]]
export const ICE_INK: readonly RGB[] = [[92, 130, 164], [134, 176, 204], [182, 216, 232], [236, 248, 252]]
export const DARK: RGB = [30, 24, 34]
export const ICE_EDGE: RGB = [54, 82, 118]

/* What seeps from a lake: how often light runs down it and how fast, and how much of it is always seen. */
export const SEEPS = { every: 0.16, pace: 4.2, least: 0.72 } as const
export const SEEP: RGB = [96, 176, 208]
/* Glints on a lake that is held back: how many at once, how long each lasts, and how large it and its light are. */
export const GLINTS = { many: 6, lasts: 1.5, r: 3.2, glow: 7 } as const
/* Birds over it: how many, how far about its middle, in how many seconds they are round, how high, how wide their wings and how fast they beat. */
export const BIRDS = { many: 4, r: 27, round: 13, high: 30, wing: 4.4, flaps: 13 } as const
export const BIRD: RGB = [244, 246, 240]
export const SHADE: RGB = [20, 22, 30]

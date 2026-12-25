import { C } from '../palette'

/* What he is made of, each with its inks from dark to lit in three lights: the faint one of the stars, the cold one of the point and the fire of the great disc. */
export interface Cloth {
  star: readonly number[]
  cold: readonly number[]
  fire: readonly number[]
}

const COLD = [C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue, C.white] as const
const FIRE = [C.abyss, C.plum, C.maroon, C.rust, C.ember, C.peach, C.starPale, C.white] as const

export const CLOTHS = {
  suit: { star: [C.abyss, C.deep, C.navy, C.slate, C.steel, C.haze, C.mist, C.white], cold: COLD, fire: FIRE },
  pack: { star: [C.void, C.abyss, C.deep, C.navy, C.slate, C.steel, C.haze], cold: [C.void, C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean, C.starBlue], fire: [C.void, C.plum, C.maroon, C.rust, C.ember, C.peach] },
  band: { star: [C.plum, C.maroon, C.rust, C.ember, C.starOrange, C.peach, C.starPale], cold: [C.plum, C.maroon, C.rust, C.ember, C.starOrange, C.peach, C.starPale, C.white], fire: [C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale] },
  glass: { star: [C.void, C.abyss, C.deep, C.oceanDeep, C.teal], cold: [C.abyss, C.oceanDeep, C.teal, C.cyan, C.ice, C.white], fire: [C.abyss, C.plum, C.rust, C.starOrange, C.starYellow] },
  joint: { star: [C.void, C.abyss, C.deep, C.navy, C.slate, C.steel], cold: [C.void, C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean], fire: [C.void, C.plum, C.maroon, C.rust, C.ember] },
} as const satisfies Record<string, Cloth>

export type ClothName = keyof typeof CLOTHS

/* His body, one unit from helmet to boots: x runs to his back, y down, z to the viewer. */
export const BODY = {
  helmet: { at: [-0.015, -0.34, 0], r: 0.148 },
  chest: { at: [0, -0.14, 0], r: 0.122 },
  hips: { at: [0.02, 0.075, 0], r: 0.108 },
  pack: { top: [0.165, -0.2, 0], low: [0.18, 0.04, 0], r: 0.078 },
  shoulder: { at: [-0.01, -0.165, 0.115], far: [0, -0.16, -0.11], r: 0.056 },
  hip: { at: [0.02, 0.1, 0.062], far: [0.02, 0.1, -0.062] },
  arm: { upper: 0.19, lower: 0.19 },
  leg: { upper: 0.2, lower: 0.19 },
} as const

/* His hand from his shoulder at rest, and how far it can go. */
export const HAND = { rest: [-0.15, 0.2], far: [-0.2, 0.16], most: 0.44 } as const

/* The glass looks ahead and a little to the viewer; from `edge` on it begins, with a ring round it. */
export const VISOR = { way: [-0.8, 0.06, 0.6], edge: 0.42, rim: 0.3 } as const

export const LIGHT = { star: 0.17, front: 0.32, frontWay: [0.25, -0.62, 0.74], cold: 1.15, falls: 0.75, least: 0.3, fire: 1.05, rim: 2.2 } as const

export const GLOW = { cold: 0.16, from: 0.82, glint: 0.9, charge: 0.55 } as const
/* The light that runs up his arm at the touch: how broad it is, in his heights, and how far it goes. */
export const CHARGE = { broad: 0.15, far: 1.3 } as const

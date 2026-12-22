import { C } from '../../render/palette'

/* A portrait's size in art pixels (LB-134): the card's head shows it beside the shield. */
export const FACE_W = 56
export const FACE_H = 60

/* A sculpted picture's empty pixel; every other value is an ink of PALETTE_HEX. */
export const NO_INK = 255

/* A living face rests, breathes, blinks and now and then moves an ear, a fin or a leaf. */
export const FACE_FRAMES = ['rest', 'breath', 'blink', 'twitch'] as const
export type FaceFrame = (typeof FACE_FRAMES)[number]

/* When a face does what, in seconds of a loop: it breathes out for the last part of every breath, blinks in the `blinks` spans and moves in the `twitches`. Each people starts at its own point of the loop (`stagger` seconds a civ id). */
export const FACE_LOOP = {
  seconds: 9.6,
  breath: 2.4,
  breathOut: 1.5,
  stagger: 0.87,
  blinks: [
    [1.3, 1.44],
    [6.1, 6.24],
    [6.4, 6.52],
  ],
  twitches: [
    [3.72, 3.9],
    [4.02, 4.2],
  ],
} as const

/* How many peoples' portraits are kept drawn, and how long a tick may spend drawing one, in ms. */
export const FACES_KEPT = 24
export const BAKE_MS = 0.8

/* The body stands this far below the picture's foot when it breathes out, and leans a little to the light. */
export const BREATH_DROP = 1
export const BODY_YAW = -0.18

/* A gone people is drawn in greys only, darkest first; GREY_POWER lifts the middle ones and GREY_STEPS spreads them. */
export const GONE_GREYS = [C.abyss, C.deep, C.navy, C.slate, C.steel, C.haze, C.mist] as const
export const GREY_POWER = 0.75
export const GREY_STEPS = 7.6
export const CRACK_INK = { dark: C.void, lit: C.haze, branch: C.steel, branchRow: 21, branchLength: 12 } as const

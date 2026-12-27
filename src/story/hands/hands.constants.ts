import { TAU } from '../base/math'
import type { Part } from '../flight/needs'
import { GROWTHS } from '../grow/grow.constants'
import type { Limb } from '../grow/grown'

/* How far his arms reach from his breast, in cells, and how he takes and lets go. `brief` seconds and `still` cells tell a click from a pull, and `part` how near to a broken part a click sets iron on it. One he goes to and who `strays` so far is followed. */
export const ARM = { reach: 32, breast: 12, over: 24, brief: 0.28, still: 7, own: 12, thing: 11, pool: 19, near: 14, part: 7, swift: 150, strays: 4 } as const

/* So near to her he works at her, and steps along her by himself; and so near to her middle in the picture the pointer lies on her. */
export const HERS = { by: 64, about: 44 } as const

/* The left button as his hand: a piece held so long at its place snaps in, and the end of his arm is shown so long after a press beyond it. */
export const GRIP = { dwell: 0.18, short: 0.8 } as const

/* How eagerly what he holds follows: toward the pointer, and over his head. */
export const EAGER = 13

/* How high a shoved thing hops, so that it tumbles, and how far ahead of him, in cells, the key looks for what answers. So near to her the tool's key goes to an open seam, and only so near to the foot of her ladder, with nothing else about, does the hands' key take him aboard. */
export const SHOVE = { hop: 34, rolls: 1.2 } as const
export const AHEAD = [10, 20, 30] as const
/* How often in a second it is asked whether the pointer is on something out of his reach, and in how many steps the way there is tried. */
export const AFAR = { hz: 8, steps: 40 } as const
export const HOME = 90
export const BOARDS = 18

/* Whether E is for a beast by him or for something else: a thing he looks at counts as so many cells nearer, and he has turned away from what he looks at so much less straight. `at`: he looks at it itself, with the water all round it. What is `under` his boots he looks at always. */
export const LOOKS = { by: 6, plain: 0.7, at: 0.9, under: 2 } as const

/* Cells a second a second, how a thing springs up from the ground, and how fast the deep sea gives iron back. */
export const FALL = { pull: 95, bounce: 0.34, slide: 0.55, soft: 26, deep: 52, blunt: 0.4, step: 3, gentle: 48 } as const

/* A glass fills in so many seconds once it is up. */
export const GLASS = { fills: 0.6 } as const

/* What is sent to her takes so many seconds. */
export const SEND_S = 0.3

/* The torch: how far one stands from the seam, how fast the flame runs along it by itself and after a hand that leads it, how near to the seam that hand has to be, and how wide it melts. A hand leads that moved `stirs` cells, and for `led` seconds after. Else it begins at the gap nearest to him, `eyes` cells on the way he looks. */
export const TORCH = { near: 38, key: 46, seam: 13, own: 34, hand: 90, ring: 26, snap: 6, stirs: 0.8, led: 0.3, strays: 0.5, melt: 2.6, off: 4, eyes: 7, hot: 95, cold: 34 } as const

/* What waits for its weld glows: how wide, how faint and strong it breathes and how slowly, under the pointer, and so much of it where the sign tells of another. Closed, a light runs once round its bead in `runS`, so much of it at a time. */
export const DUE = { r: 17, dim: 0.22, lit: 0.42, on: 0.6, others: 0.55, breathS: 2.4, runS: 0.7, runs: 0.16 } as const

/* The torch in the open dark: so far before him and so high it burns, and so many sparks a second fall from it. */
export const FLARE = { out: 11, up: 15, flat: 0.5, sparks: 16 } as const

/* Where each part of her is mended, or grows: along her, across her, and how high, in half lengths and cells. */
export const ANCHOR: Record<Part | Limb, readonly [number, number, number]> = { eye: GROWTHS.eye.at, jump: GROWTHS.jump.at, engine: [-0.6, 0.02, 7], fins: [-0.38, 0.62, 5], window: [0.4, 0, 9], legs: [-0.6, -0.66, -1] }

/* The wider ring of lights when she has grown. */
export const GREW = { ring: 40, wide: 78 } as const

/* What a plate mends, and what the hatch takes of what is brought. */
export const PLATE = { mends: 0.5, whole: 0.9 } as const
export const GIVES = { water: { air: 0.34, fuel: 0.04 }, green: { air: 0.8, fuel: 0 }, jar: { air: 0.5, fuel: 0.1 }, sheaf: { air: 0.4, fuel: 0.2 }, gourd: { air: 0.4, fuel: 0.1 } } as const

/* The gap all round a plate set on her, corner by corner and back to the first, and how long a closed one is still seen. */
export const SEAM_WAY = [[-9, -4], [-8, 1], [-5, 4], [0, 5], [5, 4], [8, 1], [9, -4], [-9, -4]] as const
export const SEAM = { cools: 0.55, least: 0.01, gone: 2.2, fades: 0.8 } as const

/* Twelve ways round, for looking about. */
export const ROUND_ABOUT: readonly (readonly [number, number])[] = Array.from({ length: 12 }, (_, k) => [Math.cos((k / 12) * TAU), Math.sin((k / 12) * TAU)] as const)

/* The ring about what E would do: half its width and height, and how faint and strong it breathes. */
export const RINGED = { rx: 9, ry: 5, dim: 0.34, lit: 0.62 } as const

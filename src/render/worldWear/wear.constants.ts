import { C } from '../palette'

/* How the worlds their star or their youth has changed are drawn (LB-144). Lengths are in the world's drawn radii. */

/* The book: worlds looked at a frame beyond those in view, how many of them for the first time, the most a share moves in a wall second, frames after which a world no longer met is let go, and the jump of the world's time (game seconds) after which all is read anew. */
export const BOOK = { hosts: 40, fresh: 6, perS: 0.5, restFrames: 900, jumpS: 60, systems: 6000 } as const
/* From this share on a world is called by it. */
export const WORN_FROM = 0.15
/* Steps of a share after which a kept picture is made anew. */
export const WEAR_STEPS = 12
/* And how far apart their numbers lie: the row of worlds looks at every eighth step of a birth disc. */
export const WEAR_STEP = 8

/* Two octaves and a third of curls in one small sheet that repeats along the tail. */
export const CURL = { w: 256, h: 64, cells: 32, seed: 0x7461696c, octaves: 3 } as const

export interface TailLook {
  inks: readonly number[]
  /* From its world's middle to its end, its half width there and the widening a radius, its fall-off, and its bend. */
  long: number
  wide: number
  opens: number
  fades: number
  bend: number
  /* How bright its root is, and the bow of gas on the star's side. */
  root: number
  bow: number
  /* Radii a second its curls drift out by, and how much they take away. */
  drift: number
  curl: number
  /* Lit pebbles in it. */
  pebbles: number
}

export const TAIL = {
  air: { inks: [C.abyss, C.plum, C.violet, C.violet, C.orchid], long: 8.5, wide: 1.05, opens: 0.2, fades: 3.6, bend: 0.05, root: 1, bow: 0.55, drift: 0.32, curl: 0.62, pebbles: 0 },
  dust: { inks: [C.crust, C.maroon, C.darkRock, C.rockyDust, C.ochre], long: 9.5, wide: 0.62, opens: 0.1, fades: 3, bend: 0.035, root: 1.1, bow: 0.25, drift: 0.2, curl: 0.5, pebbles: 34 },
  /* The last wisp of gas round a bare core. */
  core: { inks: [C.abyss, C.deep, C.indigo, C.teal], long: 6.5, wide: 1.1, opens: 0.2, fades: 2.6, bend: 0.05, root: 0.7, bow: 0.6, drift: 0.2, curl: 0.6, pebbles: 0 },
} as const satisfies Record<string, TailLook>
export type TailKind = keyof typeof TAIL

/* A world wider than `SHEET_FIRST_PX` has many pixels to each point of the sheet: what the curls leave of the gas is then worked out point by point before any pixel is laid. */
export const SHEET_FIRST_PX = 36
/* The tail's sheet: from this far on the star's side, its points a radius along and across, and half its height in radii. */
export const TAIL_SHEET = { from: 1.9, along: 20, across: 16, half: 4 } as const
export const PEBBLE_INKS = [C.rockyDust, C.ochre, C.desert] as const
/* A pebble is two pixels wide from this radius of its world, and fewer show round a small one. */
export const PEBBLE = { widePx: 16, fullPx: 14, least: 0.15, drift: 0.12, from: 1.15 } as const

/* The two balls that take the globe's place, made once by the light that falls on them from the left of their sheet: points from side to side, few at once, and many for one drawn larger than `finePx`, a few rows a frame. */
export const BALL_SHEET = { small: 64, fine: 320, finePx: 26, most: 16 } as const
/* A swollen young world: how much wider than the globe, where its edge begins to thin out, the share at which it hides the globe, and how deep its billows are. */
export const PUFF_BALL = { grows: 0.42, solid: 0.68, hides: 0.35, billows: 1.5, inks: [C.deep, C.plum, C.plum, C.violet, C.violet, C.orchid, C.orchid, C.peach, C.sand] } as const
/* The least share of the room its moons have round its globe that a swollen world leaves them. */
export const MOON_ROOM_KEPT = 0.5
/* The core: how much smaller than the giant it was, when in its stripping the giant's ball gives way to it, and the glowing cracks on its lit side. */
export const CORE_BALL = { shrinks: 0.3, from: 0.35, to: 0.65, inks: [C.abyss, C.crust, C.darkRock, C.slate, C.steel, C.haze, C.mist], hot: [C.maroon, C.ember, C.lava], crack: 0.03 } as const

/* A tail is drawn this much stronger where its world is a few pixels wide, down to none from `px` on. */
export const SMALL_TAIL = { more: 0.6, px: 14 } as const
/* In a small picture of its own a world with a full tail is this share of its usual size. */
export const STILL = { small: 0.5 } as const
/* Names keep off the bright part of a tail: a disc so far out and so wide, in radii, from this share and this radius (px) on. */
export const TAIL_TAG = { out: 2.4, wide: 1.4, from: 0.3, fromPx: 2 } as const

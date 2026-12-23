import { C } from './palette'

/* The numbers behind the death paintings (deathPaint.ts), how they are laid on the screen (deathSheet.ts) and the fireball (deathFlash.ts). Lengths are shares of the painting's own radius unless they are named PX. */
/* The three gases of a painting: the walls and threads, what fills them, and what its rims, knots and belts are of. Each star has its own three colours (deathColours.ts). */
export const HUE_FIRE = 0
export const HUE_GAS = 1
export const HUE_WIND = 2
export const HUES = 3

export const SHEET_REACH = 1.14
export const EMIT = 0.38
export const COVER = 2.4
export const FAINTEST = 0.05
/* A fading cloud loses its thin gas first and its brightest threads last, so it breaks up instead of turning into a screen of dots. */
export const WEAR = 0.95
export const WEAR_POWER = 1.6
export const TONES = 4.4
export const TONE_DROP = 0.2
export const COOLING = 0.35
export const FIRST_ROOM = 512

export const NOISE_SEED = 0x6465
export const THREAD = { coarse: 0.6, bend: 2.2 } as const

export const EDGE = 1.14
export const EDGE_FADE = 0.06
export const LIMB_MIN = 0.28
/* Near the middle a direction means little: divisions by the distance stop here. */
export const NEAR_MIDDLE = 0.1

export const BALL = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white, C.white] as const
export const RAY = [C.white, C.starWhiteBlue, C.starBlue, C.steel] as const
export const BALL_REACH = 1.22
export const BOIL_RATE = 2
export const EMBER_COVER = 3
export const DIAGONAL_SHARE = 0.45
export const BALL_EMIT = 0.28
/* How the fireball shrinks as it dies, how its rays reach, and how it boils: colours are steps of BALL. */
export const BALL_SHRINK = 0.9
export const RAYS = { light: 0.7, perMass: 60, fadeFrom: 0.1, diagonalFrom: 0.7 } as const
export const BOIL = {
  edgeScale: 3.4,
  edgeRate: 0.6,
  torn: 0.32,
  tornAt: 0.42,
  frayFrom: 0.86,
  fray: 7,
  wide: 4.5,
  fine: 9,
  wideDepth: 2.6,
  fineDepth: 1.6,
  coolest: 1.2,
  hottest: 5.6,
  limb: 0.72,
  calm: 0.35,
  middle: 0.5,
  wideSeed: 3,
  fineSeed: 7,
} as const

/* The threads run through a large ball's fire: how far they part it where it is thin, and how much hotter it burns along them, in steps of its ramp. */
export const STRAND_COVER = 0.15
export const STRAND_HEAT = 1.1
/* Every second pixel of the ball gives light. */
export const LIT_SHARE = 0.5
/* A sheet made for a brighter look serves a dimmer one until it holds this much too much. */
export const SPARE = 0.12
/* How often a sheet gives back room it has not needed since the last time: long enough to zoom in and out of a cloud and find it still there. */
export const TIDY_S = 8

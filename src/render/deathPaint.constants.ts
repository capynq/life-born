import { C } from './palette'

/* The numbers behind the death paintings (deathPaint.ts), how they are laid on the screen (deathSheet.ts) and the fireball (deathFlash.ts). Lengths are shares of the painting's own radius unless they are named PX. */
export const HUE_FIRE = 0
export const HUE_GAS = 1
export const HUE_WIND = 2

/* One colour ramp per hue, dark to bright. */
export const RAMPS: readonly (readonly number[])[] = [
  [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow],
  [C.indigo, C.teal, C.cyan, C.ice, C.white],
  [C.indigo, C.steel, C.starBlue, C.starWhiteBlue, C.white],
]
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
export const SALTS = 14
export const HEAVY = { holeFrom: 0.4, holeSpan: 0.6, neutronSpan: 0.35 } as const
export const SQUASH = { from: 0.62, span: 0.1 } as const
export const LIMB_MIN = 0.28
export const RIM_AT = 0.9
/* Near the middle a direction means little: divisions by the distance stop here. */
export const NEAR_MIDDLE = 0.1
export const LEAN_FROM = 0.2

export const TORN = {
  lump: 0.2,
  lumpScale: 2.3,
  lean: 0.2,
  holeLean: 0.42,
  holeSwell: 0.07,
  frequency: 3.1,
  threadSharp: 7,
  farShare: 0.85,
  fineScale: 2.1,
  fineSharp: 6,
  hollow: 0.4,
  holeHollow: 0.62,
  gasFrom: 0.8,
  main: 0.85,
  fine: 0.35,
  face: 0.45,
  limb: 0.28,
  light: 0.85,
  heavy: 0.4,
  holeShare: 0.85,
  clearIn: 0.25,
  clearOut: 0.3,
  gasUnder: 0.55,
  gasGain: 3,
  gasThin: 0.35,
  gasScale: 5,
} as const
export const FINGER = { splits: 14, rises: 11, height: 2.6, soft: 0.2, reach: 0.03, reachPer: 0.2, hot: 0.5, base: 0.35, gain: 0.6, fade: 0.08 } as const
export const PUFF = {
  lean: 0.04,
  lump: 0.05,
  coarse: 6,
  coarseShare: 0.6,
  fine: 12,
  fineShare: 0.4,
  back: 7,
  grain: 15,
  grainFloor: 0.55,
  grainGain: 0.9,
  floor: 0.1,
  puffs: [0.34, 0.68],
  face: 0.3,
  limb: 0.12,
  behind: [0.5, 0.8],
  behindShare: 0.18,
  edgeFrom: 0.9,
  edgeLoss: 0.45,
  gasLean: 0.45,
  gasAt: 0.62,
  gasOver: 0.5,
  rimFrom: 0.955,
  rim: 0.42,
  rimPatches: [0.35, 0.65],
  rimScale: 3,
} as const
export const NEBULA = {
  wobble: 0.1,
  wobbleScale: 3,
  grain: 8,
  grainFloor: 0.65,
  grainGain: 0.6,
  net: 4.2,
  netSharp: 4,
  netScale: 1.1,
  netDepth: 0.5,
  netGain: 0.38,
  netCalm: 0.4,
  floor: 0.1,
  swell: 0.2,
  insideTo: 0.86,
  gasTo: 0.88,
  wallAt: 0.93,
  wallWidth: 0.1,
  wall: 0.45,
  wallNet: 0.6,
  wallPatch: 0.25,
  wallScale: 5,
  wallShare: 0.88,
  rays: 26,
  rayLength: 0.42,
  ray: 0.42,
  rayEnd: 1.12,
  comb: 0.6,
  combScale: 4,
  combBend: 8,
  beltAt: 0.3,
  beltWidth: 0.06,
  beltTilt: 0.32,
} as const
export const HEART = { eye: 0.25, other: 0.1, patches: [0.4, 0.7], along: 7, across: 9 } as const
export const WALLS = { ring: 0.72, ringSquash: 0.82, eye: 0.78, eyeStretch: 1.05, tip: 0.98, eyeHole: 0.28, eyeHoleShare: 0.35, wobble: 0.6 } as const
export const LOBES = { width: 0.5, from: 0.12, turn: 3, waist: 0.1 } as const
export const HOURGLASS = { waist: 0.15, flare: 0.62, slope: 0.1, open: [0.5, 1.02] } as const

export const BALL = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white, C.white] as const
export const RAY = [C.white, C.starWhiteBlue, C.starBlue, C.steel] as const
export const BALL_REACH = 1.22
export const BOIL_RATE = 2
export const EMBER_COVER = 3
export const DIAGONAL_SHARE = 0.45
export const BALL_EMIT = 0.28
/* How the fireball swells and shrinks, how its rays reach, and how it boils: colours are steps of BALL. */
export const SWELL = { from: 0.55, by: 0.75, first: 0.3, shrink: 0.9 } as const
export const RAYS = { minScale: 0.45, light: 0.7, perMass: 60, fadeFrom: 0.1, diagonalFrom: 0.7 } as const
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
} as const

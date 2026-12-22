import { C } from '../palette'

/* The weather of a world with open skies (LB-134): one map of cloud above the ground, made from its seed and cut thinner or thicker by the climate below it. */

/* How much sky the clouds of a kind of world take, and how much of them dry ground takes away. */
export interface SkyLayout {
  cover: number
  dry: number
}

export const SKIES = {
  land: { cover: 0.36, dry: 90 },
  ocean: { cover: 0.47, dry: 60 },
  frozen: { cover: 0.24, dry: 0 },
  desert: { cover: 0.12, dry: 40 },
} as const satisfies Record<string, SkyLayout>

/* The thickness (0 to 255) at which a cloud starts to show where the cover is COVER_MID, and how far that moves with the cover. */
export const CUT = 118
export const COVER_MID = 0.3
export const CUT_PER_COVER = 300
/* What a cloud needs over a deck, or where there is no air: from CUT_ALL up none is thick enough. */
export const NO_CLOUD = 320
export const CUT_ALL = 255
/* Rain below which the ground is as dry as it gets, and above which it takes nothing away. */
export const DRY_TO = 0.05
export const WET_FROM = 0.34
/* Heat that boils a sea away thins its clouds last. */
export const HEAT_CUT = 110

/* The shape of the weather: a field stretched along the winds and bent by slower ones, a wet belt at the equator, clear belts beside it and storm tracks toward the poles. */
export const FRONT_FREQ = 2.4
export const FRONT_TALL = 5.2 / 2.4
export const FRONT_OCTAVES = 5
export const WARP_FREQ = 1.6
export const WARP_OCTAVES = 3
export const WARP = 0.34
export const FRONT_GAIN = 1.9
export const FRONT_BASE = 0.33
export const BELTS = [
  { lat: 0, wide: 0.16, more: 0.3 },
  { lat: 0.45, wide: 0.17, more: -0.26 },
  { lat: 0.95, wide: 0.25, more: 0.17 },
] as const

/* Lows that wind the fronts up round them: a few small tight storms in the warm seas, wide slow ones on the storm tracks. */
export const LOWS = 7
export const STORMS = 3
export const STORM = { from: 0.2, span: 0.25, r: 0.2, moreR: 0, turn: 6, arm: 0.55, eye: 0.07 } as const
export const LOW = { from: 0.65, span: 0.35, r: 0.42, moreR: 0.2, turn: 3.4, arm: 0.16, eye: 0 } as const

export const CLOUD_RELIEF = 0.03

/* The six steps of a cloud's light, from the dark side to full sun. */
export const CLOUD_RAMP = [C.navy, C.steel, C.haze, C.mist, C.snow, C.white] as const
export const CLOUD_NIGHT = C.navy

/* The clouds go once round their world in this long by the wall, so they slide over the ground at a walk. */
export const SKY_TURN_S = 720
/* A longer gap between two pictures, a tab left and come back to, moves them no further than this. */
export const MAX_STEP_S = 0.1

/* The widest map of clouds, the first one that is shown, and how many draws a map takes to form over what was there. */
export const CLOUD_WIDEST = 512
export const CLOUD_FIRST = 128
export const FORM_STEPS = 10

/* What the sky puts over each pixel of a globe, a byte each: nothing, a shadow of so many steps, or from CLOUD_INK up a cloud and its colour; and how much light a step of shadow takes. */
export const CLOUD_INK = 128
export const SHADOW_STEPS = 32
export const SHADOW_UNIT = 0.26 / SHADOW_STEPS

/* How high the clouds stand, in radii of the globe: far over the truth, so their shadows are seen beside them; a low sun throws them no further than this one. */
export const HEIGHT = 0.024
export const LOWEST_SUN = 0.4
export const SHADOW_REACH = HEIGHT / LOWEST_SUN
/* On a globe smaller than this a shadow would fall within its own cloud's pixels. */
export const SHADOW_FROM_R = 24
/* The thickness over which a cloud's edge is broken up (from EDGE_FROM up), and over which its shadow deepens. */
export const CLOUD_EDGE = 26
export const EDGE_FROM = -CLOUD_EDGE / 2
export const SHADOW_EDGE = 22
/* The byte that means a cloud just as thick as it needs to be. */
export const VEIL_ZERO = 64
/* From this byte up a cloud, or its broken edge, may stand over the pixel itself; below it at most a shadow. */
export const VEIL_CLOUD = VEIL_ZERO + EDGE_FROM

/* The map of how thick a cloud must be to show. */
export const CUT_COLS = 256
export const CUT_ROWS = CUT_COLS / 2

/* Blocks a veil is searched by: at most this many round the globe and half as many down it. Toward the poles a shadow of one length spans more of the turn, up to LEAST_SIN. */
export const VEIL_BLOCKS = 256
export const LEAST_SIN = 0.05
/* How far round the globe, in radians, a pixel of clear sky speaks for, and how far off the veil therefore marks a cloud: a shadow's reach and that jump, with some over for its growth beside the limb. */
export const SAFE_HOP = (2 * Math.PI) / VEIL_BLOCKS
export const MARK_REACH = SHADOW_REACH + 1.2 * SAFE_HOP

/* A cloud's light: what it has at the terminator, what the sun adds, how far its slopes lean it, and how much whiter thicker cloud is, in this many steps of its ramp, dithered by this share of one. */
export const CLOUD_LEAST = 0.18
export const CLOUD_SUN = 0.74
export const CLOUD_LEAN = 0.0062
export const CLOUD_THICK = 1 / 520
export const CLOUD_THICK_FROM = 24
export const CLOUD_STEPS = CLOUD_RAMP.length - 1
export const STEP_DITHER = 0.7

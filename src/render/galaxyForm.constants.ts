import { C } from './palette'

/* The painted look (mock variant "B + haze", docs/design/2026-12-11-traffic-and-zoom-levels.md section 8): disc base and arm gain, the one arm sharpness, dust and knot strength, the light-to-ramp curve and its cap below full brightness. */
export const FORM_LOOK = {
  base: 0.38,
  gain: 0.95,
  armSharpness: 1.8,
  dust: 0.45,
  knot: 0.75,
  cap: 0.84,
  gamma: 0.55,
  floor: 0.06,
} as const

/* An elliptical's light scale in disc radii: its members sit closer in than a disc's, so its glow is kept wider than the mock's 0.3 to reach them. */
export const ELLIPTICAL_SCALE = 0.42

/* The light ramps, step 0 unpainted: blue arms of young stars, and a warm old-star ramp from brown through gold to pale for every bulge and all of an elliptical. A cell's youth picks its ramp, old up to YOUNG_FROM and young from YOUNG_TO, mixed only between. */
export const YOUNG_RAMP: readonly number[] = [C.abyss, C.deep, C.indigo, C.slate, C.steel, C.haze, C.mist, C.starWhiteBlue]
export const OLD_RAMP: readonly number[] = [C.abyss, C.deep, C.darkRock, C.ochre, C.desert, C.starYellow, C.sand, C.starPale]
export const YOUNG_FROM = 0.35
export const YOUNG_TO = 0.6
/* Youth is held off within the bulge, CORE_WARM_FROM to CORE_WARM_TO disc radii from the centre, so every class has a warm core. */
export const CORE_WARM_FROM = 0.06
export const CORE_WARM_TO = 0.24
/* A disc's old light outside the bulge (between the arms) is the blue-grey of the disc, rising to DISC_BLUE youth from CORE_WARM_TO to DISC_BLUE_TO disc radii. */
export const DISC_BLUE = 0.7
export const DISC_BLUE_TO = 0.42
/* Knot strengths: above SOLID a knot pixel is solid, above HOT its brighter colour, above SOFT it is dithered in. */
export const KNOT_HOT = 0.85
export const KNOT_SOLID = 0.55
export const KNOT_SOFT = 0.3
export const KNOT_COLOURS = { blueHot: C.starWhiteBlue, blue: C.starBlue, blueSoft: C.cyan, pinkHot: C.orchid, pink: C.violet } as const

/* The sprite spans [-FORM_REACH, FORM_REACH] disc radii; merging tails reach further, in their own sprite. */
export const FORM_REACH = 1.25
export const TAIL_REACH = 1.9

/* Sprite resolutions step by RES_STEP from RES_MIN to RES_MAX pixels across; a kept sprite is reused while it is at least the needed size and at most RES_KEEP times it. */
export const RES_MIN = 12
export const RES_MAX = 168
export const RES_STEP = 1.26
export const RES_KEEP = 2
export const SPRITE_CACHE = 160
/* Sprite pixels built in one frame before a galaxy falls back to the nearest sprite it already has. */
export const BUILD_BUDGET_PX = 40000

/* The disc radius of the form as a multiple of its members' mean distance from the centre: the arm tips (about one disc radius) end just outside the members' outline, so the hovered outline and the form agree; the mean is steadier than the rms against a few far members. */
export const RADIUS_PER_SPREAD = 4
export const MIN_RADIUS_PX = 1.5
/* The spread a galaxy of n stars may paint at most, in world units per square root of n (a 150-star disc reads about 400). */
export const SPREAD_PER_ROOT_STAR = 45

/* Easing, in wall seconds: the member moment tensor, the size in log space (about 95% of a step in SIZE_EASE_S), the merge tails. */
export const MOMENT_EASE_S = 3
export const SIZE_EASE_S = 8
export const MERGE_EASE_S = 3
export const ANGLE_EASE_S = 6
export const MAX_STEP_S = 0.25
/* Above this axis ratio the position angle is held, not read from the moments. */
export const ROUND_HOLD_Q = 0.85
export const Q_FLOOR = { disc: 0.38, elliptical: 0.55, irregular: 0.5 } as const

/* A new class must be seen without a break for CLASS_LATCH_S wall seconds before the form changes, then crossfades over CLASS_FADE_S. */
export const CLASS_LATCH_S = 24
export const CLASS_FADE_S = 2

/* Two forms closer than PAIR_ENTER times the sum of their disc radii (whose light ends near 0.6 of them) become a merging pair, and part again beyond PAIR_LEAVE. */
export const PAIR_ENTER = 0.6
export const PAIR_LEAVE = 0.85

/* Brightness from stellar mass, below the real stars: gain = BRIGHT_MIN + (1 - BRIGHT_MIN) * log1p(M / BRIGHT_MASS_REF) / log1p(BRIGHT_MASS_TOP / BRIGHT_MASS_REF), capped at 1. */
export const BRIGHT_MIN = 0.8
export const BRIGHT_MASS_REF = 200
export const BRIGHT_MASS_TOP = 4000

/* The painted pixels give way to the real stars and clouds by the form's own size on screen: whole up to FADE_FROM_PX art pixels across its disc, gone at FADE_TO_PX, eased in log size (the zoom strip of the mock). */
export const FADE_FROM_PX = 70
export const FADE_TO_PX = 280

/* The soft haze: its gain against the form's light, the share kept once the real stars have arrived, and the tints of old and young light. */
export const HAZE_GAIN = 0.9
export const HAZE_KEEP = 0.35
export const HAZE_OLD: readonly number[] = [1, 0.82, 0.6]
export const HAZE_YOUNG: readonly number[] = [0.55, 0.7, 1]
export const HAZE_KNOT = 0.3
/* A form whose lit reach spans fewer cloud cells than HAZE_BLOB_CELLS hazes as one blob of sigma HAZE_BLOB_SIGMA disc radii. */
export const HAZE_BLOB_CELLS = 4
export const HAZE_BLOB_SIGMA = 0.3
/* Haze below this summed colour is left out of a sprite's drawn box. */
export const LIT_HAZE = 0.03

export const FORM_SALT = 0x6a1a

/* Fewer member positions than this read as none; the tracker's radius then stands in for the mean distance at FALLBACK_SPREAD_SHARE. */
export const MIN_MEMBERS_READ = 3
export const FALLBACK_SPREAD_SHARE = 2
/* A form with no sprite yet, past the frame's budget, is built at this size first. */
export const FIRST_BUILD_RES = 32
/* Merge tails below this share are not drawn. */
export const MERGE_SHOWN = 0.02
export const NO_TINT: readonly number[] = [1, 1, 1]

/* Member stars under a painted form: hashed per star against the paint share; a yielded star is one pixel of YIELD_HOT (mass at or above YIELD_BRIGHT_MASS) or YIELD_COOL, and one under YIELD_FAINT_MASS is skipped once the share passes YIELD_FAINT_SKIP. Stars within YIELD_KEEP_PX of a marker or a civilisation's crown never yield. */
export const YIELD_SALT = 0x51e1d
export const YIELD_BRIGHT_MASS = 40
export const YIELD_FAINT_MASS = 13
export const YIELD_FAINT_SKIP = 0.85
export const YIELD_KEEP_PX = 1.5
export const YIELD_HOT = C.haze
export const YIELD_COOL = C.desert

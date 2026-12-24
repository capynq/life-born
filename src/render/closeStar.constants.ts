import { C } from './palette'
import { SPOTS_FROM } from './star.constants'

/* A star close up (LB-134, the approved sheet stars-close.png of docs/design/2026-12-22-art-redesign/space). Lengths are shares of the star's radius, times seconds of the stars' own clock (starTime.ts). */

export interface StarKindLook {
  /* The surface's inks from its dark lanes to its hottest cells. */
  ramp: readonly number[]
  /* Where along the ramp the edge and the middle stand, how fast one becomes the other, and how strong the surface's own pattern is. */
  low: number
  high: number
  limb: number
  amp: number
  /* `cells` to a radius, with dark lanes this wide between them, or no cells but bands drawn out by the spin, or cloud bands torn open over the glow beneath. */
  pattern: { cells: number; lane: number } | { bands: number } | { torn: number }
  /* Its pattern is as strong on a small picture as on a large one. */
  bold?: boolean
  /* The light outside the edge: its inks outward, the ink of the edge itself, and the length of its rays, `least` and `more`. */
  halo: readonly number[]
  rim: number
  rays: { least: number; more: number; spiky: boolean }
  /* A spot's core, the ring round it, and the ring's ragged edge; none on a star too hot for spots. */
  spot: readonly [number, number, number] | null
  /* The gas in the arches over its spots, and how much taller than the Sun's they stand. */
  arch: { inks: readonly number[]; tall: number; strands: number } | null
  light: number
}

const COOL_HALO = [C.crust, C.maroon, C.starDeepRed, C.starRed] as const
const RED_ARCH = [C.starDeepRed, C.starRed, C.starOrange] as const
const GOLD_ARCH = [C.starRed, C.starOrange, C.starYellow] as const
const DARK_SPOT = [C.crust, C.maroon, C.starDeepRed] as const
const WARM_SPOT = [C.maroon, C.rust, C.ember] as const
const SMOOTH = { bands: 3 } as const

export const STAR_KINDS = {
  red: { ramp: [C.crust, C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow], low: 0.35, high: 3.7, limb: 0.5, amp: 1.25, pattern: { cells: 8, lane: 0.14 }, halo: COOL_HALO, rim: C.starDeepRed, rays: { least: 0.06, more: 0.21, spiky: false }, spot: DARK_SPOT, arch: { inks: RED_ARCH, tall: 1.35, strands: 5 }, light: 0.6 },
  orange: { ramp: [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale], low: 0.35, high: 3.75, limb: 0.5, amp: 1.25, pattern: { cells: 10, lane: 0.14 }, halo: COOL_HALO, rim: C.starRed, rays: { least: 0.06, more: 0.34, spiky: false }, spot: WARM_SPOT, arch: { inks: GOLD_ARCH, tall: 1, strands: 5 }, light: 0.8 },
  sun: { ramp: [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white], low: 0.35, high: 4.15, limb: 0.42, amp: 1.25, pattern: { cells: 12, lane: 0.14 }, halo: [C.maroon, C.starDeepRed, C.starRed, C.starOrange], rim: C.starRed, rays: { least: 0.06, more: 0.34, spiky: false }, spot: WARM_SPOT, arch: { inks: GOLD_ARCH, tall: 1, strands: 5 }, light: 1 },
  white: { ramp: [C.starOrange, C.starYellow, C.starPale, C.starPale, C.starWhiteBlue, C.white], low: 0.35, high: 4.1, limb: 0.5, amp: 2.4, pattern: { bands: 9 }, halo: [C.maroon, C.rust, C.ochre, C.starYellow], rim: C.starYellow, rays: { least: 0.05, more: 0.2, spiky: true }, spot: null, arch: null, light: 1 },
  blue: { ramp: [C.navy, C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white], low: 1.4, high: 3.55, limb: 0.5, amp: 1.7, pattern: { bands: 13 }, halo: [C.navy, C.steel, C.starBlue, C.starWhiteBlue], rim: C.starBlue, rays: { least: 0.12, more: 0.42, spiky: true }, spot: null, arch: null, light: 1 },
  giant: { ramp: [C.crust, C.starDeepRed, C.starRed, C.starRed, C.starOrange, C.starYellow], low: 0.35, high: 3.55, limb: 0.75, amp: 1.45, pattern: { cells: 2.1, lane: 0.2 }, halo: COOL_HALO, rim: C.starDeepRed, rays: { least: 0.06, more: 0.32, spiky: false }, spot: null, arch: { inks: RED_ARCH, tall: 1, strands: 2 }, light: 0.8 },
  carbon: { ramp: [C.crust, C.crust, C.starDeepRed, C.starDeepRed, C.starRed, C.starOrange], low: 0.35, high: 4.2, limb: 0.75, amp: 1.45, pattern: { cells: 2.1, lane: 0.2 }, halo: [C.crust, C.crust, C.maroon, C.starDeepRed], rim: C.starDeepRed, rays: { least: 0.06, more: 0.32, spiky: false }, spot: null, arch: null, light: 0.6 },
  brown: { ramp: [C.crust, C.maroon, C.plum, C.rust, C.ember, C.starRed, C.starOrange, C.starYellow], low: 0.2, high: 2.15, limb: 0.45, amp: 4, pattern: { torn: 13 }, bold: true, halo: [C.crust, C.maroon, C.maroon, C.starDeepRed], rim: C.maroon, rays: { least: 0.05, more: 0.12, spiky: false }, spot: null, arch: null, light: 0.3 },
  /* Dead stars, hottest first: smooth, with a thin edge of light. */
  dwarf0: { ramp: [C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white], low: 0.6, high: 2.65, limb: 0.6, amp: 0.7, pattern: SMOOTH, halo: [C.navy, C.steel, C.starBlue, C.starWhiteBlue], rim: C.starBlue, rays: { least: 0.06, more: 0.05, spiky: false }, spot: null, arch: null, light: 0.8 },
  dwarf1: { ramp: [C.slate, C.haze, C.starWhiteBlue, C.starWhiteBlue, C.white], low: 0.5, high: 3.2, limb: 0.6, amp: 0.8, pattern: SMOOTH, halo: [C.abyss, C.slate, C.steel, C.haze], rim: C.haze, rays: { least: 0.05, more: 0.04, spiky: false }, spot: null, arch: null, light: 0.8 },
  dwarf2: { ramp: [C.rust, C.starYellow, C.starPale, C.starPale, C.white], low: 0.4, high: 2.9, limb: 0.6, amp: 0.8, pattern: SMOOTH, halo: [C.crust, C.maroon, C.rust, C.ochre], rim: C.ochre, rays: { least: 0.04, more: 0.03, spiky: false }, spot: null, arch: null, light: 1.1 },
  dwarf3: { ramp: [C.maroon, C.starDeepRed, C.starOrange, C.starYellow, C.starPale], low: 0.4, high: 2.7, limb: 0.6, amp: 0.8, pattern: SMOOTH, halo: [C.crust, C.crust, C.maroon, C.rust], rim: C.rust, rays: { least: 0.03, more: 0.03, spiky: false }, spot: null, arch: null, light: 0.8 },
} as const satisfies Record<string, StarKindLook>

export type StarKind = keyof typeof STAR_KINDS

/* A star swollen at its end: rough at the edge, a few great cells. */
export const isSwollen = (kind: StarKind): boolean => kind === 'giant' || kind === 'carbon'

/* The heat (K) from which a star is orange, like the Sun, white; from BLUE_FROM_K (star.constants.ts) it is blue. */
export const ORANGE_FROM_K = 3300
export const SUN_FROM_K = 4700
export const WHITE_FROM_K = 6600
/* The heat a star shows while it still gathers. */
export const YOUNG_K = 4300

/* The surface map: one lap of longitude by pole to pole. It is baked on every BAKE_STEP-th point first, then on the ones between, BAKE_POINTS a frame and FINE_POINTS once only the finest are left. */
export const MAP_W = 1024
export const MAP_H = 512
export const BAKE_STEP = 4
export const BAKE_POINTS = 2048
export const FINE_POINTS = 1024
export const TONE_UNITS = 80
/* Once there is a surface it comes in over so many frames. */
export const REVEAL_FRAMES = 24

/* The table of the ball, radius 1 over half of TABLE_N, and so many of its lines built a frame once a star is looked at, and ahead of that. */
export const TABLE_N = 512
export const TABLE_LINES = 32
export const TABLE_LINES_AHEAD = 6
/* The face runs this far past the edge, so a pixel on it always finds a point. */
export const TABLE_PAST = 1.06
export const DEPTHS = 256
export const AXIS_TILT = 0.35

/* The surface shows from this many times the star's size on the map, and stands alone at the second. */
export const SURFACE_FROM: readonly [number, number] = [1.15, 2.6]
/* A dead star is a point there: these radii in pixels. */
export const DWARF_SURFACE_PX: readonly [number, number] = [4, 10]
/* Under this radius the edge has no detail; all of it at the second. */
export const DETAIL_PX: readonly [number, number] = [8, 24]
export const ARCHES_FROM_PX = 14
/* The bloom reads the light in blocks of four by four pixels, so on a whole surface one pixel in four stands for its row of a block: these columns, by the row, whose dither evens out over the block. */
export const LIT_COLUMN = [0, 2, 1, 3] as const
/* The rim is a line of its own ink, this wide, on a star at least so large. */
export const RIM_FROM_PX = 10
export const RIM_PX = 1.2
/* How steeply the light outside falls, how much of the dither it takes, and how far it reaches on a star with no detail and with all of it. */
export const HALO_FALL = { steep: 3.1, thin: 0.9, plain: 0.4, detail: 0.6 } as const
/* A spot is not drawn on the last sliver of the face, under this depth. */
export const SPOT_FROM_DEPTH = 0.12
/* A flattened star is brighter at its poles by so much, about the latitude whose square is `even`. */
export const POLE_LIFT = { gain: 1.6, even: 0.5 } as const
/* The last sliver of the face is no darker than this deep in it, or the edge would wear a dark ring. */
export const LIMB_LEAST = 0.1
/* How strong the surface's pattern is at the edge and in the middle, and on a star with no detail and with all of it. */
export const PATTERN = { edge: 0.45, middle: 0.55, plain: 0.35, detail: 0.65 } as const

/* Spots: steps of cover, each this many times the last. The map shows one spot from the third step and a group from the fifth (SPOTS_FROM). */
export const COVER_RATIO = Math.sqrt(SPOTS_FROM[1] / SPOTS_FROM[0])
export const COVER_FIRST = SPOTS_FROM[0] / COVER_RATIO ** 2
export const COVER_STEPS = 5
export const COVER_SPOT = 3
/* How many groups at most. */
export const GROUPS_MOST = 9
/* A spot's marks in the map: 1 to 3 for its inks from the core out, and above them the bright ground round it. */
export const MARK_INKS = 3
export const MARK_BRIGHT = 12
export const BRIGHT_LIFT = 0.5
export const BRIGHT_TO = 2.1
/* Groups: where they stand (a hash's share of the latitude, the first three nearer the equator), their size, and how many a giant has. */
/* Groups are spread round a star by the golden share of a turn. */
export const GOLDEN = 0.618
export const GROUPS = { giant: 5, least: 2, near: [0.12, 0.42], far: [0.25, 0.75], nearCount: 3, size: 0.05, vary: 0.06, swell: 0.65 } as const
/* The spots of a group after the leading one: the follower's latitude, distance and size against it, and those of a third between, which so many groups go without. */
export const FOLLOWER = { lat: 0.93, apart: 2.7, size: 0.68, turn: 50 } as const
export const THIRD = { lat: 1.08, apart: 1.5, size: 0.3, turn: 90, without: 0.4 } as const
/* A spot's edge waves, twice and five times round, and where its core and its smooth ring end. */
export const SPOT_EDGE = { slow: 0.1, quick: 0.07, quickTurn: 2.1, core: 0.52, ring: 0.8, teeth: 15, cut: 0.1, slack: 1.2, poleLeast: 0.15 } as const

/* The cells brighten and fade in turn, or the bands' waves pass: by so much, in so many seconds. */
export const PULSE = { share: 0.17, period: 17, giant: 34 } as const
/* A pattern stronger than this pulses no more than one so strong. */
export const PULSE_AMP = 1.5
/* A strong pattern on a still face smaller than this (px) is averaged under each pixel. */
export const BOLD_WHOLE_PX = 24
/* A brown dwarf's cloud bands: how they waver, how fine their threads are, where they tear open over the glow and how far that shows. */
export const TORN = { wide: 2.2, waver: 0.18, band: 0.3, fine: [3, 24], thread: 0.55, hole: 3.2, holeLean: 1.5, from: 0.47, gain: 4.6, inBand: 0.35, bandUnder: -0.1, open: [0.05, 0.32], glow: 0.5, bright: 0.8 } as const
/* The light outside the edge shifts this often. */
export const EDGE_STEP_S = 1
export const EDGE_ANGLES = 256
export const GIANT_ROUGH = 0.055
/* The light's rays by the angle: how many waves of noise a lap has, how fast they shift, and how they add to a spike or a soft tongue (longer toward the sides). */
export const EDGE_WAVES = { round: 3, lumps: 1.2, wide: 1.1, fine: 5, lumpsPace: 0.05, widePace: 0.03, finePace: 0.05, spikePace: 0.03, lumpsFrom: 7, spikesFrom: 3 } as const
export const SPIKES = { least: 0.35, more: 1.5, sharp: 2.2, share: 0.72 } as const
export const TONGUES = { gain: 1.6, wide: 0.65, fine: 0.35, up: 0.6, side: 0.7, sharp: 1.5 } as const
/* A giant's own edge starts to bend its surface here. */
export const GIANT_BEND_FROM = 0.92

/* An arch: its flow and sway; its height and the more a hash gives; its span by its group's; the thinning of each strand inside the outer one; how it leans and turns; and where along the flow its inks change. */
export const ARCH = { flow: 0.9, sway: 0.35, period: 23, tall: 0.13, vary: 0.22, wide: 2.4, foot: 0.08, widest: 0.34, lower: 0.15, narrower: 0.16, lean: 0.5, turnFrom: 0.75, turnMore: 0.75, waves: 9, bright: 0.55, dim: -0.2, inner: 0.4, cover: 0.8, thinner: 0.1, thickPx: 60, glow: 0.2, glowEvery: 4 } as const
/* Steps along an arch for each pixel of its longer side: close enough to leave no gap. */
export const ARCH_STEPS = 3.6
/* An arch is looked for only over a group this near the edge, and no farther behind it, and nothing of one is drawn nearer the middle than `foot`, or than `front` where it is behind the star; all in radii. */
export const ARCH_AT = { edge: 0.55, behind: -0.45, foot: 0.97, front: 1.004 } as const
export const STAR_SALT = { lon: 299, lat: 300, size: 400, third: 700, tall: 500, lean: 600, turn: 650, sway: 670, streak: 900, start: 1000, length: 1100 } as const
export const WIND = { streaks: 16, perPx: 0.3, most: 60, speed: 0.05, from: 1.08, to: 1.9, long: 0.05, longer: 0.13, shrink: 0.6, hot: 0.25, warm: 0.6, begin: 8, cover: 0.8 } as const
export const SURFACE_GLOW = 0.16
/* Over this radius each pixel glows less, so a star that fills the view does not burn it out. */
export const GLOW_FULL_PX = 60

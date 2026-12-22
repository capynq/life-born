import { C } from '../palette'

/* A world under a cloud deck (LB-134): a gas giant, a hot one lit from inside, an ice giant, a small giant under haze, and a greenhouse smothered in its own cloud. */
export type DeckKind = 'gas' | 'hot' | 'ice' | 'haze' | 'smother'

/* A deck is painted in this many tones, the palest first, each a ramp of six steps of light. */
export const DECK_TONES = 12

/* How a kind of deck is laid out. Belts: how many pairs of a pale lane and a dark one from pole to pole, how much that varies, how softly two lanes meet (radians), and how pale the pale ones and how dark the dark ones are. Winds: how far the swirls push the lanes about, how strong the long streaks and the rolled edges are, and how strongly the poles lose their lanes to one tone. */
export interface DeckLayout {
  pairs: number
  morePairs: number
  soft: number
  pale: readonly [number, number]
  dark: readonly [number, number]
  push: number
  morePush: number
  roll: number
  streak: number
  grain: number
  pole: number
  drift: number
}

export const LAYOUT: Record<DeckKind, DeckLayout> = {
  gas: { pairs: 6, morePairs: 5, soft: 0.018, pale: [0.08, 0.3], dark: [0.5, 0.5], push: 0.05, morePush: 0.06, roll: 0.022, streak: 0.24, grain: 0.1, pole: 0.6, drift: 1 },
  hot: { pairs: 4, morePairs: 2, soft: 0.018, pale: [0.08, 0.3], dark: [0.5, 0.5], push: 0.1, morePush: 0, roll: 0.022, streak: 0.24, grain: 0.1, pole: 0.6, drift: 1 },
  ice: { pairs: 3, morePairs: 3, soft: 0.07, pale: [0.08, 0.3], dark: [0.5, 0.5], push: 0.03, morePush: 0, roll: 0, streak: 0.07, grain: 0.03, pole: 0.15, drift: 0.7 },
  haze: { pairs: 3, morePairs: 3, soft: 0.16, pale: [0.08, 0.3], dark: [0.5, 0.5], push: 0.03, morePush: 0, roll: 0, streak: 0.07, grain: 0.03, pole: 0.15, drift: 0.5 },
  smother: { pairs: 6, morePairs: 5, soft: 0.018, pale: [0.08, 0.3], dark: [0.5, 0.5], push: 0, morePush: 0, roll: 0, streak: 0.22, grain: 0.03, pole: 0, drift: 0.6 },
}

export const DECK_RELIEF = 0.033
export const SOFT_RELIEF = 0.024
/* How hard the light leans on a deck's own height: gently, so a lane has a lit edge and a shaded one and stays one lane. */
export const DECK_STRENGTH = 0.45

/* The four ramps of a deck from its palest cloud to its darkest gap; the twelve tones are mixed between them. The gas and ice giants have five families each, one a world (giantFamilyOf). Every lane of a deck ends in the same darkest step, so the edge of the night is one even fall of light. */
type Ramps = readonly (readonly number[])[]

export const GAS_RAMPS: readonly Ramps[] = [
  [
    [C.maroon, C.ochre, C.desert, C.sand, C.snow, C.white],
    [C.maroon, C.darkRock, C.ochre, C.desert, C.sand, C.snow],
    [C.maroon, C.rust, C.rust, C.ember, C.peach, C.sand],
    [C.maroon, C.maroon, C.rust, C.rust, C.ember, C.peach],
  ],
  [
    [C.maroon, C.rust, C.ember, C.peach, C.sand, C.white],
    [C.maroon, C.rust, C.rust, C.ember, C.peach, C.sand],
    [C.maroon, C.maroon, C.rust, C.rust, C.ember, C.peach],
    [C.maroon, C.maroon, C.maroon, C.maroon, C.rust, C.ember],
  ],
  [
    [C.darkRock, C.ochre, C.desert, C.sand, C.sand, C.white],
    [C.darkRock, C.ochre, C.desert, C.desert, C.sand, C.snow],
    [C.darkRock, C.darkRock, C.ochre, C.ochre, C.desert, C.sand],
    [C.darkRock, C.darkRock, C.darkRock, C.ochre, C.ochre, C.desert],
  ],
  [
    [C.navy, C.steel, C.haze, C.mist, C.snow, C.white],
    [C.navy, C.slate, C.steel, C.haze, C.mist, C.snow],
    [C.navy, C.navy, C.slate, C.steel, C.haze, C.mist],
    [C.navy, C.navy, C.darkRock, C.rock, C.desert, C.sand],
  ],
  [
    [C.darkRock, C.rock, C.haze, C.mist, C.snow, C.white],
    [C.darkRock, C.ochre, C.desert, C.sand, C.mist, C.white],
    [C.darkRock, C.darkRock, C.ochre, C.desert, C.desert, C.sand],
    [C.darkRock, C.darkRock, C.darkRock, C.ochre, C.ochre, C.desert],
  ],
]

export const ICE_RAMPS: readonly Ramps[] = [
  [
    [C.indigo, C.teal, C.cyan, C.ice, C.snow, C.white],
    [C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice],
    [C.indigo, C.indigo, C.teal, C.cyan, C.cyan, C.ice],
    [C.indigo, C.indigo, C.indigo, C.teal, C.teal, C.cyan],
  ],
  [
    [C.oceanDeep, C.ocean, C.oceanShallow, C.oceanShallow, C.glacier, C.white],
    [C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.oceanShallow, C.glacier],
    [C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean, C.ocean, C.oceanShallow],
    [C.oceanDeep, C.oceanDeep, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean],
  ],
  [
    [C.navy, C.steel, C.haze, C.glacier, C.snow, C.white],
    [C.navy, C.slate, C.steel, C.haze, C.glacier, C.snow],
    [C.navy, C.navy, C.slate, C.steel, C.steel, C.haze],
    [C.navy, C.navy, C.navy, C.slate, C.slate, C.steel],
  ],
  [
    [C.indigo, C.cyan, C.ice, C.ice, C.snow, C.white],
    [C.indigo, C.teal, C.cyan, C.ice, C.ice, C.snow],
    [C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice],
    [C.indigo, C.indigo, C.teal, C.teal, C.cyan, C.cyan],
  ],
  [
    [C.indigo, C.teal, C.cyan, C.ice, C.snow, C.white],
    [C.indigo, C.teal, C.teal, C.cyan, C.ice, C.snow],
    [C.indigo, C.indigo, C.teal, C.teal, C.cyan, C.ice],
    [C.indigo, C.indigo, C.indigo, C.indigo, C.teal, C.cyan],
  ],
]

export const HOT_RAMPS: Ramps = [
  [C.crust, C.maroon, C.rust, C.ember, C.peach, C.sand],
  [C.void, C.crust, C.maroon, C.rust, C.ember, C.peach],
  [C.void, C.abyss, C.crust, C.maroon, C.rust, C.ember],
  [C.void, C.void, C.abyss, C.crust, C.maroon, C.rust],
]

export const SMOTHER_RAMPS: Ramps = [
  [C.maroon, C.rust, C.desert, C.sand, C.sand, C.white],
  [C.maroon, C.rust, C.ochre, C.desert, C.sand, C.sand],
  [C.maroon, C.rust, C.ochre, C.ochre, C.desert, C.sand],
  [C.maroon, C.rust, C.ochre, C.ochre, C.desert, C.desert],
]

export const HAZE_RAMPS: Ramps = [
  [C.navy, C.slate, C.steel, C.haze, C.mist, C.snow],
  [C.navy, C.slate, C.steel, C.haze, C.haze, C.mist],
  [C.navy, C.navy, C.slate, C.steel, C.haze, C.haze],
  [C.navy, C.navy, C.slate, C.steel, C.steel, C.haze],
]

/* A share of a mix this near a ramp is that ramp itself, so its colours stay its own. */
export const RAMP_SNAP = 0.2
/* The night side: a cold deck's pale lanes keep a breath of light over its dark ones; a greenhouse's are its own warm dark; a hot one shows a low step of its own ramps, lit from below, and its last light is never darker than that, so no dark ring parts its day from its night. */
export const PALE_TONES = 6
export const COLD_NIGHT = [C.deep, C.abyss] as const
export const SMOTHER_NIGHT = [C.maroon, C.crust] as const
/* What a second star lights of that night: a tone just over it, for its light falls in single pixels. */
export const SMOTHER_FAINT = [C.starDeepRed, C.maroon] as const
export const HOT_NIGHT_STEP = 1
/* A second star lights the night by the first step that is brighter than it by this much (0 to 255), so its light stays faint. */
export const LEAST_LIFT = 4

/* The dark, hot gaps of a hot giant glow: from this tone up, this much a tone. */
export const GLOW_FROM = 0.1
export const GLOW_GAIN = 380
/* The light at which the glow of the gaps is at its least; it rises from there into the night as the day leaves them. */
export const GLOW_LEAST_AT = 0.45

/* The share of a giant's warmth that reddens its deck, and the step of its palest ramp that its limb wears. */
export const GIANT_HEAT_SHARE = 0.55
export const LIMB_STEP = 3

/* The lanes by latitude, from a little past one pole to a little past the other, in this many steps. */
export const BELT_REACH = 1.6
export const BELT_STEPS = 2048

/* Storms: an oval is this many times as long as it is high, and the winds bend round it out to this many of its own radii, turning by this much at its heart (radians). */
export const OVAL_LONG = 1.75
export const OVAL_REACH = 1.7
export const SWIRL = 4.6
export const STORM_CHANCE = 0.45
export const ROW_SPOTS = 3
export const LONE_SPOTS = 6

/* The high white wisps of an ice giant show where their field stands above this. */
export const WISP_CUT = 0.86

/* The drift of the lanes: a table of this many latitudes; the whole run of the fastest lane in turns of the globe, and how long it takes; the part of a run over which one picture gives way to the other; and the least steps a run is drawn in. */
export const DRIFT_ROWS = 256
export const DRIFT_REACH = 0.045
export const DRIFT_RUN_S = 60
export const DRIFT_HANDOVER = 0.16
export const DRIFT_LEAST_STEPS = 160
export const DRIFT_MAX_STEP_S = 0.1
/* How far the lanes' own winds are averaged over (radians), the tone between those that blow one way and the other, and how far past a storm's reach the winds come back (its radii). */
export const DRIFT_SMOOTH_RAD = 0.05
export const DRIFT_MIDDLE = 0.4
export const DRIFT_STILL_TO = 0.5

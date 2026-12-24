import { DEFAULT_TILT, LIGHT_Z } from '../globeLight'
import { C } from '../palette'

/* How a colony is laid out: the kind of place it is built for. */
export const PLAN = { rock: 0, ice: 1, desert: 2, garden: 3, raft: 4 } as const

/* The steps a colony grows by, and those its lights go out or come on by; how many draws one step takes. */
export const GROWN_STEPS = 40
export const LIT_STEPS = 12
export const STEP_DRAWS = 2
/* The least that stands once anyone lives there; the share a people's own world counts as. */
export const LEAST_GROWN = 0.02
/* The least a ruin is. */
export const LEAST_RUIN = 0.3
/* An ended people's lights at their most, for a full ruin. */
export const FULL_PEAK = 400

/* Where a colony may stand: how far from the equator in turns down the globe (0 to 0.5), how level (the share of dry ground flatter than it must be), how much dry ground about it, and what each is worth. */
export const LAT_REACH = 0.21
export const LEVEL_SHARE = 0.6
export const ROOM_CELLS = 4
export const WORTH = { room: 1.4, level: 0.5, middle: 0.35, chance: 0.5, coast: 0.35, chanceAtSea: 0.02 } as const
/* The roughest ground a place may have, as a share of its world's dry ground. */
export const STEEPEST_SHARE = 0.75
/* On a world with one face to its star: how far round its noon is ever turned from the eye, over every way the light can fall (`lockedRotation`), and how squarely a place must then still be seen. */
export const NOON_ASIDE = Math.atan2(1, Math.sqrt((LIGHT_Z * Math.cos(DEFAULT_TILT)) ** 2 - Math.sin(DEFAULT_TILT) ** 2))
export const IN_SIGHT = 0.18
/* A world wetter than this has seas of its own; how many lands made for the others are kept. */
export const SEA_WORLD_WATER = 0.3
export const LIES_KEPT = 32
/* Below this mean over a year and the whole globe a world's seas have frozen over, the ground of its middle latitudes with them. */
export const FROZEN_OVER_K = 250
export const COAST = { least: 0.55, most: 0.86 } as const
/* How far apart its places lie (the cosine between two), how grown it is when each begins, and how large each may get. */
export const APART = 0.72
export const PLACES: readonly { from: number; most: number }[] = [
  { from: 0, most: 1 },
  { from: 0.35, most: 0.5 },
  { from: 0.65, most: 0.36 },
]
export const SITE_SALT = 0x3c01
export const PART_SALT = 0x3c40
/* A river this wide is not built over. */
export const WIDE_RIVER = 2

/* The plans are drawn in units of their own; SIZE turns them into radii of the globe, one size for every kind of colony. */
export const SIZE = 1.28
export const CORE = 0.052
export const NEAR = { at: 0.112, size: 0.034, more: 0.006 } as const
export const FAR = { at: 0.2, size: 0.028, more: 0.006 } as const
export const PAD = 0.032
export const COLONY_REACH = 0.33

/* The desert town: its wall, the small domes inside it, and what is built round it in turn. A number is one of those domes; a piece lies `a` to one side and `b` up, half `w` by `h` in size, with its own chance last. */
export const TOWN_WALL = 0.088
export const TOWN_DOMES = { at: TOWN_WALL * 0.62, size: 0.018, more: 0.004 } as const
export const TOWN_WORKS: readonly (number | 'pad' | 'suburb' | readonly ['glass' | 'panels', number, number, number, number, number])[] = [
  0,
  1,
  ['glass', -0.155, 0.03, 0.055, 0.013, 0.2],
  ['panels', 0.15, 0.035, 0.036, 0.024, 0.4],
  2,
  ['glass', -0.155, -0.01, 0.055, 0.013, 0.6],
  'pad',
  3,
  ['glass', -0.155, 0.07, 0.055, 0.013, 0.9],
  ['panels', 0.15, -0.03, 0.036, 0.024, 0.1],
  4,
  ['glass', -0.155, -0.05, 0.055, 0.013, 0.35],
  ['panels', 0.15, 0.1, 0.036, 0.024, 0.8],
  5,
  ['glass', -0.155, 0.11, 0.055, 0.013, 0.7],
  'suburb',
  ['panels', 0.228, 0.035, 0.032, 0.024, 0.6],
  ['panels', 0.228, -0.03, 0.032, 0.024, 0.6],
]
export const TOWN_PAD = { a: 0.06, b: -0.13, own: 0.3 } as const
export const SUBURB = { a: -0.045, b: 0.165, wall: 0.055, dome: 0.03, own: 0.45 } as const
/* The garden town: its blocks by street, a street apart, and the fields about it, one for every second block. */
export const STREET = 0.043
export const BLOCKS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [-1, 2], [1, -2], [2, -1], [-2, 1]]
export const FARMS: readonly (readonly [number, number])[] = [[0.17, 0.05], [-0.16, -0.075], [-0.165, 0.055], [0.06, -0.175], [0.165, -0.07], [-0.055, 0.175], [0.085, 0.165], [-0.075, -0.175]]

/* A building smaller than this many pixels across its half is not drawn yet, one below PIXEL_BELOW is a single one; ground works show from their own size. */
export const SHOW_FROM = 0.36
export const SHOW_SPREAD = 0.3
export const PIXEL_BELOW = 0.95
export const GROUND_FROM_PX = 2.2
/* Tubes, cracks and bridges are drawn from this many pixels across a near dome. */
export const LINE_FROM_PX = 1.5
/* A sunk hall smaller than this is a warm light on the ice, its melted ring not yet seen. */
export const HALL_FROM_PX = 2.7
export const MELT_REACH = 1.4
export const DETAIL_FROM_PX = 2.5
export const SPLIT_FROM_PX = 7
/* A place turned further away than this is not drawn. */
export const FACING_FROM = 0.1
/* The last sliver of ground at the edge of the globe, left alone. */
export const LIMB = 0.004
/* How far inside that edge the middle of a colony is kept, in pixels. */
export const RIM_PX = 0.8

/* The star's height over the ground: full day, dusk (each building at a moment of its own), and the dither of the ground works between. */
export const BRIGHT_FROM = 0.4
export const DUSK = 0.02
export const DUSK_SPREAD = 0.09
export const GLOW = { core: 0.3, warm: 0.18, dim: 0.08 } as const

/* By a building's own chance: whose lights go out last, which domes are green inside, which halls grow plants, which lines are lost in a ruin. */
export const LAST_LIGHT = 0.98
export const GREEN_DOMES = 0.4
export const PLANT_HALLS = 0.35
export const LINES_LEFT = 0.5
/* A dome from its middle out: its window by day, its bright and warm light at night, the hole in a broken one; and how far to the star a side is in full light, or in half. */
export const DOME = { window: 0.55, bright: 0.45, warm: 0.85, broken: 0.72, sunny: 0.4, half: -0.3, shine: 0.2 } as const
/* A sunk hall from its middle out: its hearth, its floor, its wall of ice. */
export const HALL = { heart: 0.38, floor: 0.72, wall: 0.92 } as const

/* What the ground works are made of: in full light, in low light, unlit at night (-1 leaves the ground as it is), and lit at night (-1 for no lights). */
export interface Material {
  hi: number
  low: number
  night: number
  lamp: number
  glow: number
}
const of = (hi: number, low: number, night = -1, lamp = -1, glow = 0): Material => ({ hi, low, night, lamp, glow })

export const MAT = {
  packed: 0, kerb: 1, tube: 2, tubeLamp: 3, panel: 4, panelEdge: 5, melt: 6, meltEdge: 7, crack: 8, crackLamp: 9, iceWall: 10, warmFloor: 11, warmHeart: 12, wall: 13, yard: 14, glass: 15, glassRib: 16, path: 17, grain: 18, meadow: 19, orchard: 20, soil: 21, deck: 22, deckEdge: 23, foam: 24, bridge: 25, padRim: 26, padFloor: 27, rubble: 28, dust: 29, hollow: 30, plants: 31,
} as const

export const MATERIALS: readonly Material[] = [
  of(C.darkRock, C.slate),
  of(C.rock, C.rockyDust),
  of(C.mist, C.haze, C.slate),
  of(C.white, C.mist, C.slate, C.starYellow, GLOW.dim),
  of(C.oceanShallow, C.ocean, C.oceanDeep),
  of(C.ocean, C.oceanMid, C.oceanDeep),
  of(C.ocean, C.oceanMid, C.oceanDeep, C.oceanMid),
  of(C.oceanShallow, C.ocean, C.oceanMid),
  of(C.oceanShallow, C.ocean, C.oceanMid),
  of(C.oceanShallow, C.ocean, C.oceanMid, C.starYellow, GLOW.dim),
  of(C.white, C.mist, C.steel, C.glacier),
  of(C.peach, C.ember, C.slate, C.starOrange, GLOW.warm),
  of(C.starPale, C.starPale, C.steel, C.starPale, GLOW.core),
  of(C.starPale, C.sand, C.ochre, C.ochre),
  of(C.rust, C.maroon, C.maroon, C.maroon),
  of(C.grass, C.forest, C.taiga, C.sulfur, GLOW.dim),
  of(C.white, C.mist, C.slate, C.steel),
  of(C.sand, C.desert),
  of(C.starYellow, C.ochre),
  of(C.sulfur, C.grass),
  of(C.jungle, C.taiga),
  of(C.ochre, C.rockyDust),
  of(C.white, C.mist, C.steel, C.steel),
  of(C.steel, C.slate, C.navy, C.navy),
  of(C.ice, C.cyan),
  of(C.mist, C.haze, C.slate, C.starYellow, GLOW.dim),
  of(C.mist, C.haze, C.slate),
  of(C.steel, C.slate, C.navy),
  of(C.steel, C.slate, C.navy),
  of(C.rockyDust, C.darkRock),
  of(C.slate, C.navy, C.deep),
  of(C.grass, C.forest, C.slate, C.sulfur, GLOW.warm),
]

/* The shells of upright buildings, from the lit side to the far one. */
export const SHELLS = {
  white: [C.white, C.mist, C.steel],
  sandy: [C.starPale, C.sand, C.ochre],
  warm: [C.starPale, C.peach, C.ember],
  ruin: [C.haze, C.steel, C.navy],
} as const
/* What is left of each made thing once its people are gone; what is not named stays as it was, -1 is gone. */
export const RUINED: Readonly<Record<number, number>> = {
  [MAT.melt]: -1, [MAT.meltEdge]: -1, [MAT.iceWall]: MAT.rubble, [MAT.warmFloor]: MAT.hollow, [MAT.warmHeart]: MAT.hollow, [MAT.plants]: MAT.hollow,
  [MAT.wall]: MAT.path, [MAT.glass]: -1, [MAT.glassRib]: MAT.rubble, [MAT.panel]: MAT.rubble, [MAT.panelEdge]: MAT.hollow,
  [MAT.grain]: MAT.dust, [MAT.meadow]: MAT.dust, [MAT.orchard]: MAT.dust, [MAT.soil]: MAT.dust, [MAT.path]: MAT.dust,
  [MAT.deck]: MAT.rubble, [MAT.deckEdge]: MAT.hollow, [MAT.foam]: -1, [MAT.padRim]: MAT.rubble, [MAT.padFloor]: MAT.hollow,
}
export const ROOFS: readonly number[] = [C.white, C.peach, C.sand, C.peach, C.mist]
export const SHADOWS: readonly number[] = [C.abyss, C.steel, C.maroon, C.taiga, C.oceanDeep]

/* A layout is made in slices of this many cells, so no frame waits for one. */
export const CELLS_A_SLICE = { dry: 512, room: 64 } as const

/* The steps of growth a card's small pictures tell apart. */
export const MARK_STEPS = 4

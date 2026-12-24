/* A people's ships (LB-143): the traits a family is dealt, what a ship is for, and how long each kind is drawn. */

export const FAMILY_SALT = 0x5a1f

export const BODY = { needle: 0, blade: 1, pod: 2, slab: 3, twin: 4, horns: 5, leaf: 6, beads: 7, hammer: 8, hoop: 9 } as const
export const BODIES = 10
export const FIN = { none: 0, swept: 1, forward: 2, stub: 3, sail: 4, disc: 5 } as const
export const FINS = 6
export const METALS = 5
export const MARK = { band: 0, spine: 1, chevron: 2, tail: 3, twinBand: 4 } as const
export const MARKS = 5
export const ENGINES_MOST = 3
export const GLOWS = 4

export const PURPOSE = { shuttle: 0, freighter: 1, builder: 2, miner: 3, liner: 4, colony: 5, warship: 6 } as const
export const PURPOSES = 7

/* A part's outline. */
export const SHAPE = { taper: 0, oval: 1, ring: 2, hex: 3 } as const

/* The one size rule of a craft: by purpose, its length in art pixels on the map and how much faster than the common craft it grows on the way in. The common growth is 1 up to Z0 and 1 + CRAFT_GROWTH at CRAFT_FULL_ZOOM, slow at first (CRAFT_EASE): a world is still small then, and its ships must not hide it. */
export const SHIP_LENGTH: readonly (readonly [number, number])[] = [[3, 0.75], [4, 1.35], [4, 1.35], [4, 1], [4, 2.1], [4, 2.9], [4, 1.8]]
export const CRAFT_GROWTH = 3.55
export const CRAFT_FULL_ZOOM = 27000
export const CRAFT_EASE = 2.1
/* Craft cross the screen a little slower than they grow. */
export const CRAFT_SPEED_GAIN = 0.8

/* From this drawn length a craft shows its people's hull; below it is a dart, and under SPECK_PX one pixel that warms as it grows. */
export const TYPED_FROM = 4.2
export const DART_PX = 3
export const SPECK_PX = 2.2

/* A ship's picture: its least length, the turns it is cut at, the sides its light comes from, and how many pictures are kept. From FULL_SHADE_FROM the light falls off fully toward the dark side, and from SEAMS_FROM a seam shows where two parts of the hull meet. */
export const LEAST_PX = 5
export const FULL_SHADE_FROM = 9
export const SEAMS_FROM = 26
export const TURNS = 32
export const LIGHTS = 8
export const SPRITES_KEPT = 800
export const LAMP_GLOW = 0.3
export const BURN_GLOW = 0.5

import { C } from './palette'

/* How galaxies look from afar (LB-134, docs/design/2026-12-22-art-redesign/galaxies, A with C's points). Lengths are in radii of the painted galaxy, sizes in art pixels, times in wall seconds unless said otherwise. */

export const FORM_SALT = 0x6a1a
export const FIRST_ID = 1
/* The clouds of a ragged galaxy. */
export const CLOUDS = 4

/* The painted radius is the halo's own (rt times this); a galaxy with no halo takes DWARF_REACH world units per square root of ten stars. */
export const HALO_REACH = 0.95
export const DWARF_REACH = 38
export const DWARF_STARS = 10
/* A halo the tracker has no galaxy of its own for (two that meet are tracked as one) is painted beside the galaxy it meets when it holds this much. */
export const COMPANION_MASS = 150

/* A galaxy never paints smaller than a mark whose size still tells its mass, nor than half the way to its neighbour. */
export const MARK = { base: 4.5, dwarf: 4.5, dwarfMass: [150, 800], giant: 5, giantMass: [700, 5500], blend: 2.4, gap: 0.5, gapMost: 1.5 } as const

/* What a reading becomes: the spin (v/sigma) that makes a disc, gas share that lights arms, massive-star share, mean star age in game seconds. */
export const READ = { every: 2, firstAtOnce: 2, spin: [0.16, 0.7], core: 0.4, body: 0.7, reach: 1.1, kinStars: 12, hotMass: 16, gas: [0.03, 0.2], clumpGas: [0.06, 0.16], clumpHot: [0.1, 0.28], age: [200, 2400], round: [0.5, 1], heavy: [900, 4500], omega: [0.008, 0.035], omegaShare: 0.5 } as const
/* Readings are eased over so many game seconds, so a noisy spin does not flip a galaxy. */
export const READ_EASE_GAME_S = 90

/* A disc is entered at this eased spin and left at that one; levels move once a value is LEVEL_HOLD of a level past the edge; a shape is kept SHAPE_HOLD_S and changes into the next over SHAPE_FADE_S. */
export const DISC_ENTER = 0.5
export const DISC_LEAVE = 0.25
export const DISC_FIRST = 0.35
export const LEVEL_HOLD = 0.25
export const LIFE_LEVELS = 4
export const CLUMP_LEVELS = 2
export const HEAVY_LEVELS = 2
export const SHAPE_HOLD_S = 8
export const SHAPE_FADE_S = 3
export const DISC_STRENGTH = 0.92

/* Easing: how a value covers about 95% of a step. */
export const SIZE_EASE_S = 8
export const MASS_EASE_S = 8
export const MERGE_EASE_S = 3
export const ANGLE_EASE_S = 6
export const FEED_EASE_S = 3
export const GAP_EASE_S = 6
/* The most a disc turns in one frame, in seconds of its turning. */
export const TURN_MOST_S = 0.25
export const PLACE_EASE_S = 2
export const PRESENCE_EASE_S = 2
export const MAX_STEP_S = 0.25
/* A centre that moves further than this share of the radius in one frame has changed source, and the picture slides there. */
export const PLACE_JUMP = 0.15
/* Above this axis ratio a ball's position angle is held, not read. */
export const ROUND_HOLD_Q = 0.85

/* Tides: the nearest partner closer than `far` sums of radii pulls a tail out, whole from `near`; a partner much lighter pulls none. */
export const TIDE = { near: 1.2, far: 2.2, mass: [0.05, 0.3], shown: 0.03, reach: 2.05 } as const

/* Sprites span EXTENT radii each way and step in size by SPRITE_STEP from SPRITE_LEAST cells; SPRITE_FIRST is made at once so nothing waits unseen. SPRITE_ROOM is how many cells of galaxies are kept in all, TIDE_ROOM of tides. */
export const EXTENT = 1.12
export const SPRITE_LEAST = 16
export const SPRITE_STEP = 1.35
export const SPRITE_MOST = 238
export const SPRITE_FIRST = 12
export const SPRITE_FINER = 1.15
export const SPRITE_ROOM = 900000
export const TIDE_ROOM = 1500000
/* A size nobody has asked for in so many frames is not finished. */
export const JOB_KEPT_FRAMES = 30
/* The work of one frame, in field samples (about a millisecond in Chrome), and how a cell is sampled: 3 x 3 or 2 x 2 while small. */
export const BAKE_SAMPLES = 1200
export const SUPERSAMPLE = { small: 34, fine: 100 } as const

/* A stamp is painted again when the disc's rim has turned, or the radius grown, by so many pixels, or another value moved by STAMP_SLACK. */
export const STAMP_TURN_PX = 0.8
export const STAMP_GROW_PX = 0.3
export const STAMP_SLACK = 0.012
/* The stamps painted again in one frame, in pixels of their squares: past it the rest are laid as they were and come first in the next frame, so a fast zoom through two large galaxies costs what one does. A stamp whose size is off by more than STAMP_STALE never waits. */
export const STAMP_ROOM = 24000
export const STAMP_STALE = 0.1

/* The handover, by the diameter on screen: the paint is whole to PAINT_PX[0] and gone at [1]; points of the same light come in over POINTS_IN_PX and go over POINTS_OUT_PX; the members' own dots come back over STARS_PX. */
export const PAINT_PX: readonly [number, number] = [115, 240]
export const POINTS_IN_PX: readonly [number, number] = [100, 190]
export const POINTS_OUT_PX: readonly [number, number] = [190, 400]
export const STARS_PX: readonly [number, number] = [110, 330]
export const POINTS = 2600
export const POINTS_BATCH = 200
export const POINT_TRIES = 10
/* Above 1, points keep to the bright places, so arms still read as they break up. */
export const POINT_GATHER = 1.4
export const POINT_SALT = 0x9e11

/* Small marks are opened a little so their arms read, and a disc opens toward face-on as its real stars arrive. */
export const TILT = { least: 0.58, small: [12, 34], open: 0.88, near: [46, 92], bulge: 0.55 } as const

/* Old light from deep red to gold (young pale, late deep), new light from navy to pale blue; dust sinks both to maroon. */
export const OLD_PALE: readonly number[] = [C.abyss, C.maroon, C.rust, C.ochre, C.desert, C.starYellow, C.starPale]
export const OLD_DEEP: readonly number[] = [C.abyss, C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale]
export const BLUE: readonly number[] = [C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue]
export const KNOT = { pinkHot: C.orchid, pink: C.violet, blueHot: C.starWhiteBlue, blue: C.starBlue } as const
export const DUST = { lit: C.rust, old: C.maroon, faint: C.plum } as const
/* Light to ramp steps, and the thin dithered seam between two flat steps (wider in the faint rim). */
export const TONE = { gamma: 0.62, old: 6.1, blue: 7.9, cut: 0.22, oldWins: 1.12, seam: 0.42, rimSeam: 0.8, knot: 0.42, knotHot: 0.72, knotFrom: 9 } as const
/* A ball's light by radius, in the tones it is painted in: how bright its middle is, how fast it falls, where it has gone to nothing and how gently it thins out there. */
export const BALL = { peak: 1.05, scale: 0.33, power: 0.92, end: 1.12, thin: 2 } as const
export const SHELL = { count: 3, first: 0.42, apart: 0.16, light: 0.05, in: 0.09, out: 0.035 } as const
/* Below this tone a ball is laid as scattered points, its density falling to nothing. */
export const SCATTER_BELOW = 2
/* Light too faint for any tone. */
export const NO_LIGHT = 0.0002
/* The grain of a ball's stars, strongest in its middle parts and gone toward its rim. */
export const GRAIN_OF = { from: [0.05, 0.3], to: [0.3, 0.7], share: 0.5 } as const
/* Steps of the light to tone table and the light it ends at; how many grains there are; where the dust belt of a tilted disc lies and how wide it is. */
export const TONES = 8192
export const TONE_MOST = 1.25
export const GRAINS = 4096
export const BELT = { at: 0.27, wide: 0.055 } as const
export const TAIL_TONE = { gamma: 0.7, steps: 6.2, brightest: 5 } as const

/* The soft light round a painted galaxy: an inner warm glow and a wide one, and the share of it kept once the real stars have come. */
export const HAZE = { core: 0.2, corePad: 2, coreGain: 0.55, wide: 0.5, widePad: 3, wideGain: 0.22, keep: 0.4 } as const
export const HAZE_CORE: readonly number[] = [1, 0.7, 0.4]
export const HAZE_OLD: readonly number[] = [0.9, 0.5, 0.35]
export const HAZE_YOUNG: readonly number[] = [0.35, 0.55, 1]
export const NO_TINT: readonly number[] = [1, 1, 1]

/* A picture on the card or in the finder: the galaxy's radius as a share of its side. */
export const PICTURE = { reach: 0.43 } as const

/* A feeding hole lights the middle from this share of its limit, whole while the galaxy is small and gone as the hole itself is drawn. */
export const CORE = { from: 0.05, feed: [0.03, 0.8], gonePx: [70, 130], jetFrom: 9, jetReach: 0.85, glow: [3, 9] } as const

/* Member stars under a painted form: hashed per star against the paint share. A yielded star is one pixel when it is bright (mass at or above YIELD_BRIGHT_MASS; YIELD_GREAT from YIELD_GREAT_MASS) and is left to the paint otherwise. Stars within YIELD_KEEP_PX of a marker or a civilisation's crown never yield. */
export const YIELD_SALT = 0x51e1d
export const YIELD_BRIGHT_MASS = 40
export const YIELD_GREAT_MASS = 100
export const YIELD_KEEP_PX = 1.5
export const YIELD_HOT = C.haze
export const YIELD_GREAT = C.starWhiteBlue

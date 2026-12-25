import { C } from '../palette'

/* The disc a giant is born with (LB-144), as drawn. Its size on screen stands for its true one, on a scale all of them share: DISC_RATIO[0] of the giant's own radii at DISC_RATIO_AT AU, DISC_RATIO[1] more for every tenfold, from DISC_RATIO_LEAST up to DISC_RATIO_JOIN. From there on a disc is a great one: DISC_GREAT[0] more at the very most, two thirds of that by DISC_GREAT[1] of a tenfold further out. */
export const DISC_RATIO_AT = 0.15
export const DISC_RATIO: readonly [number, number] = [5, 2.2]
export const DISC_RATIO_LEAST = 4
export const DISC_RATIO_JOIN = 7
export const DISC_GREAT: readonly [number, number] = [5, 0.2]
/* A great disc is not a small one blown up: its plates, ringlets and moons' gaps keep the size they have in the widest ordinary disc, in steps of one of this many parts, and up to FINE_GAPS narrow gaps are swept in it by moons too small to be seen, this wide as shares of its width. */
export const FINE_STEPS = 16
export const FINE_GAPS = 14
export const FINE_GAP_WIDE: readonly [number, number] = [0.007, 0.02]
export const DISC_INNER = 1.42
/* The room between the giant and its disc, and the width a disc needs to be there and to be there in full, px. */
export const DISC_CLEAR_PX = 1.5
export const DISC_WIDTH_PX: readonly [number, number] = [1.5, 4.5]
/* How much of the way to the next world's path it may take: less where that world has a disc of its own. */
export const DISC_ROOM = 0.68
/* From afar worlds are drawn far larger than the room between their paths: a disc is never cut shorter than this many of its giant's radii, or it could not be seen there. */
export const DISC_LEAST = 2.6
export const DISC_ROOM_SHARED = 0.47
/* The discs a name keeps off, laid along it: how far short of its ends the last one stops, in its half height, and how much smaller it is there. */
export const TAG_END = 0.5
export const TAG_THIN = 0.5
/* The lasting ring hides craft once this much of it has come out of the disc. */
export const RING_HIDES = 0.5
/* A dark moat of this many px keeps orbits off it. */
export const DISC_MOAT_PX = 1.6
/* How flat it is seen and how far it leans, by the giant's seed. */
export const DISC_FLAT: readonly [number, number] = [0.34, 0.42]
export const DISC_LEAN: readonly [number, number] = [0.14, 0.32]
/* A ring that stays behind lies level, so the disc comes to lie as it does over this part of its life; without one, the moons' paths open to the map's circles after the disc is gone. */
export const DISC_LEVELS: readonly [number, number] = [0.6, 0.95]
export const MOONS_OPEN_UNTIL = 1.12

/* Its ages, by the share of its life that is over: its moons open their gaps, the gaps widen, the dust runs low, and it is gone. */
export const GAPS_OPEN: readonly [number, number] = [0.08, 0.3]
export const GAPS_WIDEN: readonly [number, number] = [0.4, 0.8]
export const GAPS_WIDER = 1.9
export const DUST_LOW: readonly [number, number] = [0.42, 0.85]
export const DUST_KEPT = 0.42
export const DUST_GONE: readonly [number, number] = [0.84, 1]
export const NEWBORN_UNTIL: readonly [number, number] = [0.1, 0.3]
export const EDGE_SOFT: readonly [number, number, number] = [0.3, 0.16, 0.4]
export const FROST_FROM: readonly [number, number, number] = [0.95, 0.6, 0.42]
export const NEWBORN_POWER = 1.2
/* A moon shows once its gap is this far open. */
export const MOON_FROM_GAP = 0.35

/* The gap of a moon: a share of the disc's width by the moon's size, never under GAP_LEAST_PX, all of them together at most GAPS_MOST of the disc. */
export const GAP_WIDE: readonly [number, number] = [0.045, 0.1]
export const GAP_LEAST_PX = 2.4
export const GAPS_MOST = 0.5
/* No moon is wider than its gap: the gap is this many of the moon's radii. */
export const GAP_MOONS = 2.4
/* Which moons have room for a gap is asked at these zooms, from the closest out, each this many times further than the one before. */
export const OWNER_ZOOMS: readonly [number, number] = [8, 16384]
export const OWNER_ZOOM_STEP = 1.19
/* Discs painted anew in one frame for their age alone. */
export const REPAINTS_A_FRAME = 2

/* Its make-up from the inside out: STEPS samples of plates and ringlets. */
export const STEPS = 1024
/* A drawn disc reads them as a table of this many entries a pixel, for three widths of a pixel laid on the tilted disc. */
export const READS_PER_PX = 4
export const FEET = 3
/* A stage and a moon's place are held to these steps, so a table is made anew only when it would look different. */
export const STAGE_STEPS = 256
export const PLACE_STEPS = 512

/* A disc that reaches far past the view is the ground its moons are seen on: over these reaches, px, its light falls to this share. */
export const DISC_WALL_PX: readonly [number, number] = [500, 1500]
export const DISC_WALL_LIGHT = 0.58
export const LIGHT_Z = 0.4
export const SHADED = 0.16
export const SHADOW_EDGE: readonly [number, number] = [0.8, 1.15]
/* The shadow is laid anew once its far end would have moved by one of this many parts of a pixel. */
export const SHADOW_STEPS = 2

export const WARM: readonly number[] = [C.crust, C.maroon, C.rust, C.ochre, C.desert, C.sand, C.starPale]
export const DUSTY: readonly number[] = [C.crust, C.maroon, C.rust, C.ember, C.desert, C.sand, C.starPale]
export const COLD: readonly number[] = [C.abyss, C.navy, C.slate, C.steel, C.haze, C.mist, C.white]
/* Light through the disc from behind: thin places glow, thick ones stay dark. */
export const BACKLIT: readonly number[] = [C.crust, C.maroon, C.rust, C.ember, C.peach, C.starYellow]
export const BACKCOLD: readonly number[] = [C.abyss, C.navy, C.slate, C.steel, C.haze, C.starPale]
/* A disc with no star to light it glows by the warmth of the one it goes round, less and less further out. */
export const HOT: readonly number[] = [C.crust, C.maroon, C.rust, C.ember, C.peach, C.sand]
export const FAR: readonly number[] = [C.abyss, C.deep, C.plum, C.plum, C.violet, C.orchid]
export const FAR_FROM: readonly [number, number] = [0.32, 0.72]

/* The warm glow of the dust nearest the young giant: this far out, this strong at first. */
export const GLOW_REACH = 0.3
export const GLOW = 0.12
export const GLOW_INK = C.ember

/* A star behind it: how much of its light a thick place takes, how far round the star the disc is lit through, and how far that is worked out, in star radii. */
export const STAR_EDGE = 1.04
export const STAR_TAKEN = 1.15
export const STAR_GLOW_LEFT = 0.25
export const THROUGH_REACH = 0.8
export const STAR_REACH = 4
/* The size of a star on screen, px, over which the disc's plates come to show on it. A smaller one wears one dark band, this much of its radius to either side and no thinner than so many px. */
export const STAR_PLATES: readonly [number, number] = [9, 14]
export const BAND = { half: 0.36, leastPx: 1 } as const
export const BAND_INK = C.crust

/* A disc with this little dust left does not answer the pointer. */
export const HIT_DENSITY = 0.12
/* Over so much dust a name keeps off the disc and a mark goes round it. */
export const DUST_SEEN: readonly [number, number] = [0.02, 0.2]

/* A picture of a disc past the edge of the view is cut off this many px at a time. */
export const CLIP_STEP_PX = 32

/* In a small picture of its own: how far the disc reaches as a share of the frame's width, and in its giant's radii, for an ordinary one and the greatest; the giant is never smaller than STILL_GIANT_PX. */
export const STILL_REACH = 0.485
export const STILL_GIANT_PX = 2.5
export const STILL_OUTER: readonly [number, number] = [3.9, 6.2]
/* The shares of its life at which the card pictures each age of a disc but the last, when it is gone. */
export const DISC_AGE_SHOWN: readonly [number, number, number] = [0.04, 0.4, 0.78]

/* The disc of one with no star (loneBook.ts): how far it reaches at the least in the radii of the one it goes round, how softly a brown dwarf's ends, and no ice anywhere in it, as nothing lights it from outside. */
export const LONE_RATIO_LEAST = 5
export const LONE_SOFT = 0.35
export const LONE_FROST = 2
/* The game seconds after a giant is torn away over which its star's light gives way to its own warmth, in so many steps. */
export const LONE_TURN_S: readonly [number, number] = [0.5, 14]
export const TURN_STEPS = 64
/* How bright the far reaches of a disc glow by themselves, for an ordinary one and the greatest. */
export const OWN_FAR_GLOW: readonly [number, number] = [0.2, 0.8]
/* The warmth of a lost giant's own ball: where a dark place of it stands on the ramp, how much light adds at most and how soon, and over which part of its disc's life it goes cold. */
export const WARM_FROM = 0.22
export const WARM_MORE = 0.66
export const WARM_LIGHT = 80
/* How softly the warmth passes from a dark place to a lighter one, as a share of the whole change. */
export const WARM_DITHER = 0.3
export const WARMTH_FADES: readonly [number, number] = [0.6, 1]

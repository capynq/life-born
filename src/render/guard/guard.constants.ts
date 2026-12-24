/* Warships on guard and the wrecks they leave (LB-143, step 7). */

/* The two sides of a people at war with itself: those it began with, and those that rose. */
export const SIDE = { own: 0, risen: 1 } as const

/* Ships round the seat of a people in a civil war: SEAT_SHIPS[0] at SEAT_LIGHTS lights, one more for each doubling, up to SEAT_SHIPS[1]. */
export const SEAT_SHIPS: readonly [number, number] = [2, 4]
export const SEAT_LIGHTS = 6
/* The most of one side at a front world or over a home world at war, and the ships a taker leaves over a world it took, for how many years. */
export const SIDE_MOST = 3
export const TAKER_SHIPS = 2
export const TAKER_YEARS = 1e5

/* Two orbits seen from a little above, in world radii: the defenders' outside the stations' and the attackers' outside that, rolled against each other. Seconds a round; the attackers go the other way. */
export const SHELLS: readonly { reach: number; roll: number; period: number }[] = [
  { reach: 1.92, roll: 0.3, period: 170 },
  { reach: 2.36, roll: -0.24, period: -230 },
]
export const FLAT = 0.3
/* Where each ship of a side stands on its orbit, in turns: defenders all round the world, attackers in a line. */
export const POSTS: readonly (readonly number[])[] = [
  [0, 0.5, 0.25, 0.75],
  [0, 0.085, 0.17, 0.255],
]

/* The most of its world's radius a warship is long. */
export const WARSHIP_SHARE = 0.36
export const GUARD_BURN = 0.3
/* The seconds a ship takes to come or to leave. */
export const EASE_S = 2
/* A lamp on each hull, from PAIR_FROM_PX one at each end: the attackers' in the map's war colour, breathing once in LAMP_PERIOD seconds. */
export const LAMP_FROM_PX = 7
export const PAIR_FROM_PX = 14
export const PAIR_APART = 0.3
export const LAMP_PERIOD = 6
export const LAMP_GLOW = 0.35

/* The other side of a civil war flies the same hulls in another metal, this many further on in METAL. */
export const RISEN_METAL = 2

/* Wrecks a ship lost at a war's end leaves, by what happened there. */
export const WRECKS = { seat: 3, front: 3, home: 3, taken: 4 } as const
export const WRECKS_FALLEN: readonly [number, number] = [3, 6]
/* The years after which the first wreck of a field is gone; the last goes when ruins do (WORLD.ruinFadeYears). */
export const FIRST_GONE_YEARS = 30
/* A wreck is two halves until HALVES of its life, one half until HALF, then a few specks that go one by one. */
export const HALVES = 0.3
export const HALF = 0.65
export const SPECKS = 4
export const SPECK_SPREAD = 0.55
export const TUMBLE_PERIOD = 140
/* How far a wreck strays from its orbit, in world radii, and from its even place on it, in the gaps between them. They keep one pace, so they never bunch. */
export const STRAY = 0.09
export const JITTER = 0.4
/* From this length a wreck shows its people's hull. */
export const WRECK_HULL_PX = 5
/* One pixel in this many is burnt out of a hull this long or longer, and its torn edge is scorched. */
export const BURNT_FROM_PX = 14
export const HOLES = 26
export const WRECK_SUNS = 8
export const WRECKS_KEPT = 400
/* The most home worlds whose own word on their last war is kept. */
export const TOLD_KEPT = 32

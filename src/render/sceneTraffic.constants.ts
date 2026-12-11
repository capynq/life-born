/* In-system craft as the system view draws them (LB-133 step 6). */

/* A hop between two worlds lasts its Hohmann transfer round the star (from the two orbits and the star's mass); a hop to a moon and a shuttle to a ring habitat are taken as these many years (days, a convention: the drawn moon orbits are not to scale). */
export const MOON_HOP_YEARS = 4 / 365
export const SHUTTLE_YEARS = 0.5 / 365

/* Lanes: at most MAX_MOON_LANES of the seat's moons; NEAR_WORLDS of the worlds nearest the seat at hop reach 1 and at most MAX_HOP_LANES at reach 2; MAX_SHUTTLES shuttles on a ring; builders from at most MAX_BUILDER_SOURCES of the inner rocky worlds. */
export const MAX_MOON_LANES = 3
export const NEAR_WORLDS = 2
export const MAX_HOP_LANES = 6
export const MAX_SHUTTLES = 6
export const MAX_BUILDER_SOURCES = 3

/* A hop whose real length lasts at least VESSEL_MIN_S wall seconds at the current pace is drawn as itself, on the world clock; a shorter one is a steady flow, each craft crossing its lane in the lane kind's TRIP_S wall seconds. */
export const VESSEL_MIN_S = 1.5
export const HOP_TRIP_S = 5
export const MOON_TRIP_S = 2.2
export const SHUTTLE_TRIP_S = 1.6
export const BUILDER_TRIP_S = 6

/* A path bulges away from the star by this share of its length (a transfer arc); a moon hop and a shuttle by MOON_BEND, to one side. */
export const HOP_BEND = 0.22
export const MOON_BEND = 0.3
/* Builders aim at the shell within this many radians either side of their world's direction, and between BUILDER_DEPTH and 1 of its radius. */
export const BUILDER_SPREAD = 0.8
export const BUILDER_DEPTH = 0.88

/* A craft is a head pixel and a tail of CRAFT_TAIL_PX behind it; a launch's vessel a 2 x 2 head and LEG_TAIL_PX of trail. Nothing is drawn under CRAFT_MIN_ALPHA of the system view, and a shuttle not while its ring is under SHUTTLE_MIN_PX. */
export const CRAFT_TAIL_PX = 2
export const LEG_TAIL_PX = 7
export const CRAFT_MIN_ALPHA = 0.35
export const SHUTTLE_MIN_PX = 5
/* A launch's leg runs from its world to LEG_REACH x the system's outermost drawn orbit, at least LEG_MIN_PX. */
export const LEG_REACH = 1.3
export const LEG_MIN_PX = 40

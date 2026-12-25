/* No star of a pair is drawn farther from the other than this many times the drawn radius of their mean distance: the farthest point of the most drawn-out path, widened to clear the planets'. */
export const PAIR_REACH_MOST = 3
/* On the map a pair stands, and only one tick in this many (a power of two) looks at it again: its discs change as slowly as stars age. */
export const MAP_REST_TICKS = 8
/* Pairs out of view that may stay in the book before it is swept. */
export const KEPT_SPARE = 64
/* What is left of a pair that has ended goes from where it was drawn to where the sim has it over this long. */
export const PART_S = 2.4

/* A body that moved less than this between two pictures stands, in world units. */
export const STANDS_WITHIN = 1e-6

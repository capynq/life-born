/* The picture of two stars on their paths (LB-137), in art pixels of a 48-pixel frame. */
export const PAIR_FRAME_MARGIN = 2
/* Both discs together take at most this share of the frame's half width, so the way between them shows. */
export const PAIR_DISC_SHARE = 0.72
/* The room kept between the discs, and how far two in one cloud of gas sink into each other. */
export const PAIR_ROOM = 2
export const PAIR_SUNK = 0.75
/* The dots of the two paths, and of the gas one star takes from the other. */
export const PATH_DOT_EVERY = 3
export const PATH_INK: readonly number[] = [58, 68, 102]
export const FLOW_INK: readonly number[] = [255, 168, 88]
export const FLOW_DOT_EVERY = 2

/* The steps of a turn at which a pair inside its swarm is drawn anew. */
export const WAY_STEPS = 48

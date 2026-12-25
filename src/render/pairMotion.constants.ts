/* A pair turning faster than CALM_FROM turns a wall second slows on screen, and stands from CALM_TO on: its paths are lit instead. RATE_EASE_S smooths the measured rate. */
export const CALM_FROM = 0.5
export const CALM_TO = 1
export const RATE_EASE_S = 0.3
/* A pair that stood goes on forward to its true place, at most this many radians a second and easing in over CATCH_EASE_S. */
export const CATCH_RATE = 2.5
export const CATCH_EASE_S = 0.5
/* Under reduced motion a pair takes its true place once this share of its motion is drawn. */
export const STILL_RUN = 0.5
/* A changed orbit (a common envelope, a death, a lost star) eases to its new shape over this long. */
export const SHAPE_EASE_S = 0.9
/* The longest wall step taken as one. */
export const PAIR_STEP_MOST_S = 0.1
/* Radians under which a lag is over. */
export const LAG_NIL = 1e-4

/* Room kept between the two discs at their nearest, art pixels by stage. Inside a common envelope they stand at ENVELOPE_SHARE of their radii together, sunk into each other's gas. */
export const PAIR_GAP_CLOSE_PX = 1.5
export const PAIR_GAP_PX = 2
export const PAIR_GAP_FLOW_PX = 6
export const ENVELOPE_SHARE = 0.9
/* A shape this near the one it eases to, all its parts summed, is there. */
export const SHAPE_NIL = 1e-3
/* Radians from its place of rest at which one body is there. */
export const REST_NIL = 1e-3

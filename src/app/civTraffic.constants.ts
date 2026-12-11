/* The galaxy level's traffic knobs (LB-133 step 2). Ships fly their real flight on the world clock; a flight that would show for less than SHORT_FLIGHT_S of wall time is drawn as the short streak instead. Trade flow dots travel on the drawn routes. */

/* A flight whose whole length is under this many wall seconds at the current years a second is drawn as the streak: shown for LIFE.ship, never ahead of its real place. */
export const SHORT_FLIGHT_S = 0.6
/* How long a streak shows, in wall seconds (LIFE.ship). */
export const STREAK_LIFE_S = 1.3
/* The most flights kept; past it the latest arrivals go first. */
export const MAX_FLIGHTS = 320
/* The world year is extrapolated from the last frame by the commanded rate, at most this many wall seconds, and a clock with no frame for CLOCK_STALE_S is taken as stopped. */
export const EXTRAP_MAX_S = 0.25
export const CLOCK_STALE_S = 1

/* Trade flow. The lane is a drawn route; the volume is the sim's own link transfer (trade.ts: min(0.5, 0.25 x flowMul) x the stock gap of the two lights, per link update), read from the lights' shipped stock. */
export const FLOW_COEF = 0.25
export const FLOW_COEF_CAP = 0.5
/* A transfer under FLOW_MIN draws nothing; each FLOW_PER_DOT above it adds a dot, up to FLOW_MAX_PER_ROUTE. */
export const FLOW_MIN = 0.04
export const FLOW_PER_DOT = 0.3
export const FLOW_MAX_PER_ROUTE = 5
/* The most flow dots in one frame; past it routes are kept by rank of transfer, largest first. */
export const FLOW_MAX_DOTS = 480
/* Dots travel this many screen pixels a wall second, at any zoom. */
export const FLOW_SPEED_PX = 14
export const FLOW_ALPHA = 0.5
/* A dot fades over this share of the route at each end. */
export const FLOW_END_SHARE = 0.12

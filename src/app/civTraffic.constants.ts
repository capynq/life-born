/* The galaxy level's traffic knobs (LB-133 step 2). Ships fly their real flight on the world clock; a flight that would show for less than SHORT_FLIGHT_S of wall time is drawn as the short streak instead. Trade flow runs as lights on the lanes in view (render/glass/lanes.ts). */

/* A flight whose whole length is under this many wall seconds at the current years a second is drawn as the streak: shown for LIFE.ship, never ahead of its real place. */
export const SHORT_FLIGHT_S = 0.6
/* How long a streak shows, in wall seconds (LIFE.ship). */
export const STREAK_LIFE_S = 1.3
/* The most flights kept; past it the latest arrivals go first. The frame's most rows: 256 in flight and 96 landed in the recent-launch log. */
export const MAX_FLIGHTS = 352
/* The most streaks live at once: a launch seen while this many still glide is not drawn (it is still played once, so it never appears late). At the fastest stops a few hundred launches land in a second. */
export const MAX_STREAKS = 40
/* A ship's trail behind its head, in pixels: at least SHIP_TRAIL_MIN_PX (never back past its origin), else this share of its path. */
export const SHIP_TRAIL_MIN_PX = 4
export const SHIP_TRAIL_SHARE = 0.25
/* The world year is extrapolated from the last frame by the commanded rate, at most this many wall seconds, and a clock with no frame for CLOCK_STALE_S is taken as stopped. */
export const EXTRAP_MAX_S = 0.25
export const CLOCK_STALE_S = 1

/* Trade flow (civFlow.ts). A lane's busyness is the lights it carries toward the capital (civTrunk.ts) times the gross figure of its two ends (least lit share times least stock as a share of the cap) times the civ's pattern multiplier. Under FLOW_MIN_BUSY it shows nothing; else its level is the whole log2 of that, up to FLOW_LEVELS - 1: a frontier leaf is level 0, a lane carrying 8 lights or more the top level. */
export const FLOW_MIN_BUSY = 0.25
export const FLOW_LEVELS = 4
/* A link's busyness is eased over this many seconds of traffic time, so a lane at a fast clock does not blink with each table read. */
export const FLOW_SMOOTH_S = 2
/* A lane whose nearer end is this many pixels past the view is not drawn; nearer, it comes in by degrees. */
export const LANE_OFF_PX = 60

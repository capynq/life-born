import { ERA } from '../systems/world/config'

/* Traffic on a home world's globe (LB-133 step 4): flow marks on the drawn roads and sea lanes, air arcs between the biggest cities and a stream to orbit. Numbers only; the rules are in worldTrafficPlan.ts and the drawing in worldTraffic.ts. */

/* The globe radius in pixels from which marks move: the Cities view once its roads stand apart (below this they are a tangle the marks only add noise to), the quiet Countries view from closer still. */
export const TRAFFIC_R = 40
export const QUIET_TRAFFIC_R = 56

/* Marks per link come on a ladder of powers of two (0, 1, 2, 4, 8): a mark keeps its place when the ladder steps, and the odd marks of the ladder run the other way. A link's weight crosses these to reach each step. */
export const LADDER = [0, 1, 2, 4, 8] as const
export const LADDER_AT = [0.5, 1.6, 3.2, 6] as const

/* By world era (ERA): a link's weight per log2 of 1 + PEOPLE_SCALE x its towns' people (millions, their geometric mean), the most marks a link carries, and the land speed in pixels a second at the globe's surface. Camps have no routes; villages of the usual 20 to 50 thousand send a single slow cart and hamlets none, kingdoms and the early modern age one or two, the industrial age streams of four, the space ages up to eight. */
export const PEOPLE_SCALE = 40
export const ERA_WEIGHT = [0, 0.6, 0.7, 0.7, 0.6, 0.7, 0.7, 0.7] as const
export const ERA_MAX = [0, 1, 2, 2, 4, 8, 8, 8] as const
export const ERA_SPEED_PX = [0, 2.2, 2.6, 3, 4.2, 5, 5, 5] as const
/* A sea lane's marks move this much faster than the land's. */
export const LANE_SPEED = 1.3

/* A link across a border: open countries trade at this share, a closed one (either side's `open` under 0.5) at a thin share; none at all between two countries at war. */
export const OPEN_BORDER = 0.7
export const CLOSED_BORDER = 0.25
/* The weight jitters by this much either way per link (keyed by its two regions), so equal towns do not draw equal roads. */
export const JITTER = 0.25

/* The quiet Countries view keeps one mark, a pale dot with no tail, on a link that would carry this many or more in the Cities view. */
export const QUIET_FROM = 4

/* Air routes, from the space age: the biggest living towns, the most pairs drawn and the shortest arc (radians) worth one, their marks' speed and the arc's height (globe radii) at its middle. */
export const AIR_ERA = ERA.space
export const AIR_TOWNS = 6
export const AIR_PAIRS = 4
export const AIR_MIN_ARC = 0.3
export const AIR_MAX_ARC = 2.6
export const AIR_SPEED_PX = 20
export const AIR_ALT = 0.07
/* An aircraft's dark trail behind its head, in pixels. */
export const AIR_TRAIL = 2
/* A pair of towns this big each (millions) flies two marks. */
export const AIR_BUSY_SIZE = 40

/* The stream to orbit from the capital: marks rise eastward over ORBIT_SWEEP radians of longitude to ORBIT_ALT globe radii and fade out near the top; more when the people has a home ring. */
export const ORBIT_MARKS = 2
export const ORBIT_RING_MARKS = 4
export const ORBIT_SWEEP = 0.45
export const ORBIT_ALT = 0.4
export const ORBIT_SPEED_PX = 9
export const ORBIT_FADE_T = 0.85

/* On screen: no mark within this many pixels of a link's ends (the towns), and marks at least MIN_GAP_PX apart (a short link drops to the step that fits). */
export const INSET_PX = 2
export const MIN_GAP_PX = 3
/* At most this many marks a frame over the whole globe. */
export const MAX_MARKS = 800
/* A step of the flow clock longer than this (a stall, a load) moves nothing. */
export const MAX_STEP_S = 0.25
/* The night side's marks glow this much: a light, well under the smallest town's glow (0.36). */
export const NIGHT_GLOW = 0.1
export const AIR_NIGHT_GLOW = 0.08

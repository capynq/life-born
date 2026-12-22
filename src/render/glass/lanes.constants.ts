/* The map's moving lights (LB-133): trade along the lanes of each people, over the ground and under the stars. */

/* The gap between a lane's lights at each level (civTraffic FLOW_LEVELS). Each gap divides the one before it and all divide LIGHT_LOOP_PX, so a lane that grows busier keeps every light it has and only gains some between them. */
export const LIGHT_GAP_PX = [64, 32, 32, 16] as const
export const LIGHT_LOOP_PX = 256
export const LIGHT_SPEED_PX = 16
/* About this many lights at most in view; past it each lane drops lights one by one, a busy lane keeping most of its own. */
export const LIGHTS_MAX = 150
export const LIGHTS_BUSY_KEEP = 0.6
/* A lane longer than this counts as this long in that sum. */
export const LANE_COUNTED_PX = 300
export const LANE_LEAST_PX = 6
/* A people's busiest lane, at least this long, carries its lights in full, as close as this level's. */
export const LEAD_LEAST_PX = 12
export const LEAD_LEVEL = 1
export const LANE_END_PX = 4
export const TAIL_END_PX = 3
/* A lane bows aside by this share of its length. */
export const LANE_BOW = 0.16
export const LANE_BOWED = 1.04
/* The busiest lanes in view carry a thread of single dots; a chosen people's carry more. */
export const THREADS = 10
export const THREADS_CHOSEN = 22
/* A chosen people's busiest lanes are lit from end to end. */
export const LANES_LIT = 12
export const THREAD_EVERY_PX = 4
export const THREAD_END_PX = 5
export const SHIP_WAKE_PX = 12

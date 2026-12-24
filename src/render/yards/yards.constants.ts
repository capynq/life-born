import { C } from '../palette'

/* The yards where a people puts its ships together before they leave (LB-143, step 9). Lengths are in shares of a builder's drawn length unless they say otherwise. */

/* The slips for a swarm's builders: the first for the craft that always fly, each after it for the ones the lane gains as it is drawn longer. */
export const SLIPS = 3
/* From rail to rail, and how far the rails reach before the bow and behind the stern. */
export const SLIP_WIDE = 0.86
export const RAIL_FORE = 0.12
export const RAIL_AFT = 1.18
/* The width of the big slip in shares of a colony ship's length, and its rails. */
export const BIG_WIDE = 0.6
export const BIG_FORE = 0.06
/* The seconds a big slip takes to come in with the launch that tells of it, which its ship leaves in the same moment. */
export const LAUNCH_IN_S = 0.2
/* The rows of short arms that hold a hull, and how far they reach in from the rail. */
export const ARMS: readonly number[] = [0.08, 0.36, 0.64, 0.92]
export const ARM = 0.1

/* The years a launch of a colony ship keeps its slip standing: the sim's own log of launches goes back as far. */
export const SLIP_YEARS = 2e7

/* A hull is begun at BEGUN of the time to its departure and done at DONE; it is cut into blocks from amidships out, the frames FRAMES_AHEAD blocks before the plates. */
export const BEGUN = 0.05
export const DONE = 0.92
export const BLOCKS = 9
export const BLOCKS_SMALL = 5
export const BLOCKS_FROM_PX = 14
export const FRAMES_AHEAD = 3
export const FRAME_INKS: readonly [number, number] = [C.steel, C.slate]
/* The engines glow this much on a hull that is done. */
export const WARM = 0.25
/* The part of a real trip's length before it leaves in which its builder is put together: the sim tells of it no sooner. */
export const ROW_BUILD_SHARE = 0.5

/* A ship leaves on its slip's own line and has come over to the lane this many of its lengths on. */
export const STANDS = 5
/* Where on its leg a colony ship has turned from its slip's line to its own. */
export const SWING = 0.3
/* How wide a ship that leaves right against its way turns, as a share of the leg up to SWING. */
export const SWING_WIDE = 0.12
/* A yard first seen with more of its own parts there than this grows in, as one that was hidden. */
export const FOUND_SHARE = 0.05

/* Tugs: the length of a builder from which they fly, their own length, the seconds of a round and the share of it they lie still at each end. */
export const TUG_FROM_PX = 13
export const TUG_SHARE = 0.27
export const TUG_LEAST_PX = 4.2
export const TUG_ROUND_S = 21
export const TUG_REST = 0.2
export const TUGS = 2
export const TUG_BURN = 0.3
/* How far beside the outer rails they fly and how far past the bow, in builder's lengths. */
export const TUG_SIDE = 0.24
export const TUG_AHEAD = 0.05
/* A yard whose builders would be shorter than this is not drawn. */
export const LEAST_PX = 1.5
export const LAMP_PERIOD = 5
export const LAMP_GLOW = 0.3

export const SUNS = 8
export const HULLS_KEPT = 160
export const YARDS_KEPT = 48
/* The steps a slip comes in by. */
export const SHARES = 8

/* How a home world gets from one known state to the next (LB-142). A change is spread over the time since the state before, between these two, in seconds: the longest is also the most a picture ever trails the truth. */
export const WAY_LEAST_S = 0.6
export const WAY_MOST_S = 1
/* The part of that time one road or one town takes for itself; the rest is when its turn comes. */
export const OWN_PART = 0.4
/* The way is drawn in steps: this many a second on a globe up to STEP_R in radius, fewer on a larger one as its picture costs more, and never under the least. */
export const STEP_HZ = 10
export const STEP_R = 150
export const STEP_LEAST_HZ = 4
/* The clock never takes more than this from one frame. Longer than OUT_OF_SIGHT_S without a frame (a hidden tab), or without one globe being drawn, is time away: the state found then is shown as it is. */
export const FRAME_MOST_S = 0.25
export const OUT_OF_SIGHT_S = 0.5
/* The clock stands once a paused world has not moved for STANDS_S, and one that is not paused for STALL_S: a frame of a busy sim can come late by a good part of a second, and that is no pause. */
export const STANDS_S = 0.15
export const STALL_S = 2
/* How uneven the edge of a colour is as it spreads, in cells. */
export const RAGGED = 1.6
/* The steps of harm a scar is drawn in, and the least harm that shows. */
export const SCAR_STEPS = 16
export const SCAR_FROM = 0.05
/* A town a war has just taken or sacked wears a ring that thins out over this long. */
export const RING_S = 0.9
/* A new cart, boat or craft waits this long for its road to grow, then comes in over MARK_IN_S; one whose way is gone fades over MARK_OUT_S as it goes on. */
export const MARK_WAIT_S = 0.6
export const MARK_IN_S = 0.4
export const MARK_OUT_S = 0.8
/* Salts of the turns of the cells, the towns and the pieces of a front. */
export const CELL_SALT = 0x3a71
export const TURN_SALT = 0x59d3
export const FRONT_SALT = 0x1c85

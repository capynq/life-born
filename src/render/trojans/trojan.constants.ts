import { C } from '../palette'

/* The swarms that share a giant's orbit (LB-144). Rocks a swarm, all of them once the orbit is `fullPx` wide, `least` from afar. */
export const SWARM_ROCKS = { most: 150, least: 16, fullPx: 150 } as const

/* A swarm is a long drop on the orbit: how far its rocks spread along it, in radians, on the side of the giant and on the far side, and across it, as a share of the orbit and never more than a share of the way to the next one. */
export const SWARM_SPREAD = { near: 0.26, far: 0.5, across: 0.07, gapShare: 0.3 } as const
/* A rock sways along the orbit by up to this many radians, once in some `turns` rounds of the giant. */
export const SWARM_SWAY = { most: 0.05, turns: 3 } as const

/* Old dark rocks, redder than those of a belt. */
export const SWARM_LOOK = { face: C.rockyDust, lit: C.rust, mid: C.maroon, dark: C.maroon } as const
export const SWARM_SIZE = { two: 0.88, three: 0.97, lit: 0.8, mid: 0.4 } as const

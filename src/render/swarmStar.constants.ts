import { C } from './palette'

/* A swarmed star on the map (W5, world-sim design 11.5): its halo's flux is cut by (1 - SWARM_FLUX_CUT x swarm); its core moves down the star ramp toward deep red as the swarm grows to a half, and from a half on it is the dull wine red no bare star has (the clue). From a half on it never yields to its galaxy's painted form. */
export const SWARM_FLUX_CUT = 0.9
export const SWARM_WINE_FROM = 0.5
export const SWARM_WINE = C.rust
export const SWARM_KEEP = 0.5

/* The infrared halo in the civilisations view: a Bayer-dithered disc of radius SWARM_HALO_R + SWARM_HALO_GROW x swarm px, its inner part wine red and its rim maroon, its density SWARM_HALO_BASE + SWARM_HALO_GAIN x swarm at the centre, halved for a derelict. */
export const SWARM_HALO_R = 3
export const SWARM_HALO_GROW = 3
export const SWARM_HALO_BASE = 0.5
export const SWARM_HALO_GAIN = 0.45
export const SWARM_HALO_INNER = 0.5
export const SWARM_HALO_DERELICT = 0.5
export const SWARM_HALO_RIM = C.maroon

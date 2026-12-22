/* How big a star's plates are drawn (LB-133, owner 2026-12-22), in art pixels. On the map DOT_PER_CORE x the star's dot, at least DOT_MIN_PX, the star inside DOT_CORE_SHARE of it. In the system view inside the innermost world's path by ROOM_GAP_PX, held to CAGE_PX; a star too big for that (a giant) still has CORE_MAX_SHARE of the radius at most, and a close pair fits inside whole, PAIR_GAP_PX clear. Close up the star is CORE_SHARE of the radius from FULL_CORE_PX of its own on, so the shell grows a little slower than its star between the two. */
export const DOT_PER_CORE = 1.52
export const DOT_MIN_PX = 2
export const DOT_CORE_SHARE = 0.34
export const CAGE_PX: readonly [number, number] = [11, 26]
export const ROOM_GAP_PX = 2
export const CORE_MAX_SHARE = 0.62
export const PAIR_GAP_PX = 1.5
export const CORE_SHARE = 0.44
export const FULL_CORE_PX = 30

/* A star's light round its plates: its halo is cut by this share of what is caught. */
export const SWARM_FLUX_CUT = 0.9
export const DERELICT_FLUX_CUT = 0.5
/* Its own glow close up. */
export const CLOSE_GLOW = 0.5
export const CLOSE_GLOW_CUT = 0.6
/* From this share on a star's plates are seen on the map and stand for it. */
export const PLATED_FROM = 0.05
/* From this share on a swarmed star never yields to its galaxy's painted form. */
export const SWARM_KEEP = 0.5
/* The star-capital's rings stand this far outside its plates (art px). */
export const PLATE_RING_GAP_PX = 4

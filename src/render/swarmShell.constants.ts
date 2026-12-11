import { MAP_INK } from './civInk'

/* The collector swarm in the system view (W5, world-sim design 11.5): a shell of collector dots on SHELL_RINGS great circles of one sphere, at SHELL_ORBIT_SCALE x the drawn orbit of the builder's home world (another light: its outermost habitable world, else the middle of its habitable zone), never inside SHELL_MIN_PX. Each circle is cut in SHELL_SEGMENTS arcs, each filled to the swarm's share, so the arcs cover the share of the shell. The circles are tilted between SHELL_TILT[0] and SHELL_TILT[1] radians and turn at SHELL_TURN radians a second of the civ clock, alternate circles the other way. A dot every SHELL_DOT_PX pixels along the arc, dithered at SHELL_FRONT of the system view's alpha on the near half and SHELL_BACK on the far half. */
export const SHELL_ORBIT_SCALE = 1.5
export const SHELL_MIN_PX = 9
export const SHELL_RINGS = 4
export const SHELL_SEGMENTS = 3
export const SHELL_TILT: readonly [number, number] = [1.05, 1.32]
export const SHELL_TURN = 0.07
export const SHELL_DOT_PX = 2
export const SHELL_FRONT = 0.7
export const SHELL_BACK = 0.35
/* A swarm this full closes its arcs into whole circles. */
export const SHELL_WHOLE = 0.97
/* At most this many dots a circle, so a deep zoom on a huge shell costs no more than a large one. */
export const SHELL_MAX_DOTS = 3000

/* A derelict (W5): grey arcs broken into SHELL_PIECES pieces each, every piece adrift at its own small rate (up to SHELL_DRIFT radians a second) and pushed off the circle by up to SHELL_SCATTER_PX, so the arcs drift apart; drawn at SHELL_DERELICT of a held swarm's alpha. */
export const SHELL_PIECES = 3
export const SHELL_DRIFT = 0.02
export const SHELL_SCATTER_PX = 2
export const SHELL_DERELICT = 0.8
export const SHELL_DERELICT_NEAR = MAP_INK.endedEdge
export const SHELL_DERELICT_FAR = MAP_INK.ended

/* A home world's ring in the system view (W5, design 11.3): a flat ellipse RING_MARK_PAD_PX outside the planet's disc, squashed to RING_MARK_FLAT, its arc the ring's share; up to RING_MARK_HABITATS of its habitats as brighter dots on it. */
export const RING_MARK_PAD_PX = 3
export const RING_MARK_FLAT = 0.34
export const RING_MARK_HABITATS = 12

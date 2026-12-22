import { C } from './palette'

/* A ringed world's ring is a solid ellipse under SMALL_RING_PX of radius, where the close-up's dithered bands break into loose dots, dissolves into those bands from there to FULL_RING_PX, and is left out under RING_FROM_PX. */
export const RING_FROM_PX = 2.5
export const SMALL_RING_PX = 7
export const FULL_RING_PX = 11
/* The least room between a small world and its ring, and the least width of the ring, in px. */
export const RING_CLEAR_PX = 1.2
export const RING_WIDTH_PX = 1.3
export const RING_MIN_COS = 0.24
/* The share of a ring's width averaged into one pixel, and the density a pixel needs. */
export const RING_BLUR = 0.12
export const RING_DENSITY = 0.3
/* Where the world's shadow falls on it: lighter than on the large ring, or a few pixels of it would read as a gap. */
export const SMALL_RING_SHADOW = C.slate

/* A world past this radius that is not the view's own is drawn flat on the map: its globe would be rendered whole for nothing. */
export const MAP_GLOBE_MAX_PX = 24
/* A moon under this radius is one pixel in its own ink. */
export const MOON_GLOBE_FROM_PX = 1.4

/* Under this radius a world is four pixels: too few for its surface, so it shows the two inks of its day side (its class's until its globe is made), with the darker where its night would be, or it would be dimmer than its own orbit. */
export const TINY_WORLD_PX = 1.58
export const TINY_LIT_FROM = -0.2
/* How far toward the star a pixel of a painted world counts as its full day, as a share of its radius. */
export const DAY_LIT_FROM = 0.3
export const NIGHT_INKS: readonly number[] = [C.void, C.abyss, C.deep, C.navy]
/* Its globe is asked for only from this zoom on, so it is ready by Z0 and costs a wide view nothing. */
export const TINY_GLOBE_FROM_ZOOM = 200

export const LAVA_GLOW_PAD_PX = 1
export const LAVA_GLOW = 0.5

/* A world whose surface is not baked yet: its class in two tones with a night side, lit as the globe is. */
export const FLAT_LIGHT_FLAT = 0.9
export const FLAT_LIGHT_Z = 0.436
export const FLAT_LIT_FROM = 0.45
export const FLAT_NIGHT = C.navy

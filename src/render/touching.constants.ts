/* Two stars that share one skin (LB-144 step B): two balls with a smooth neck between, lengths in shares of the smaller one's radius. */

/* The wall seconds from two stars apart to one body, and back. */
export const JOIN_S = 4
/* The share of that way over which the one body comes in over the two stars. */
export const BODY_IN: readonly [number, number] = [0.12, 0.42]
/* From this share on the two are pointed at and marked as one. */
export const JOINED_AS_ONE = 0.5
/* How wide the skin is drawn smooth between the two: `least`, and more with their depth. */
export const NECK = { least: 0.42, perDepth: 2, most: 1.1 } as const
/* How much darker the neck is (steps of the ramp), and from which share of the way from a star's middle to the seam it darkens. */
export const NECK_DARK = { by: 1.15, from: 0.25 } as const
/* How far the patterns of the two run into each other at the seam. */
export const SEAM_WIDE = 0.5
/* The outline of the body is known at so many places along it. The nearest the neck comes to a pixel past it is found in so many steps, and its skin over a pixel in at most so many, or to so many pixels. */
export const PROFILE_STEPS = 256
export const NECK_STEPS = 3
export const SKIN_STEPS = 9
export const SKIN_NEAR_PX = 1
/* No steeper than this at the very edge, as a share of the smaller radius. */
export const NECK_SLOPE = 0.08
/* One body in no motion of its own, on the map or while the clock runs too fast to follow it, rests this far from side on (radians), and turns there in about so long. */
export const REST_TURN = 0.45
export const REST_EASE_S = 1.2

/* The small skin: one point in so many of the close-up's each way, and so many lines of it baked a frame. */
export const SMALL_SHIFT = 2
export const SMALL_LINES = 6
export const SKINS_KEPT = 12
/* A picture makes them in slices of so many lines. */
export const PICTURE_LINES = 1
/* The share of a lone star's light on the sky that each of the two gives, and the step of its ramp that has that light's ink. */
export const TWIN_LIGHT = 0.7
export const LIGHT_STEP = 3

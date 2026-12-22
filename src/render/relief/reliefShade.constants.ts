/* How a solid world's ground is lit (LB-134). */

/* Light to brightness: the terminator falls away softly and full light sits near the top of a six-step ramp. */
export const LIGHT_POWER = 0.8
export const LIGHT_SCALE = 5.2
/* Just past the terminator the last light fades over this much of the sphere. */
export const DUSK_FROM = -0.1
export const DUSK_TO = 0.16
/* Where the ground turns from its darkest lit step to its night colour. */
export const NIGHT_AT = 0.02
export const NIGHT_WIDTH = 0.12
/* The part of a brightness step that is dithered into the next one; the rest is flat, so the ground stays calm as it turns. */
export const STEP_DITHER = 0.6
export const GLINT_FROM = 0.975
export const GLINT_SCALE = 110
export const HAZE_Z = 0.42
/* The rim of air, in pixels a radius, and how densely it is dithered. */
export const RIM_PER_R = 26
export const RIM_DENSITY = 0.8
/* The radii between which a tiny globe's calmer limb gives way to the full one. */
export const TINY_RIM_R = 10
export const FULL_RIM_R = 16
export const CRACK_DAY_GLOW = 0.18
export const CRACK_NIGHT_GLOW = 0.75
/* Fresh impact melt: the heat at which the rock is white hot, runs, or has a black crust. */
export const HOT_BRIGHT = 0.62
export const HOT_MELT = 0.3
export const HOT_CHAR = 0.06

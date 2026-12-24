import { C } from './palette'

/* A blast seen from inside a system or a close-up (blastLight.ts). Its fire is many times the view there, so as it outgrows the view (the grown cloud's radius as a share of the view's half diagonal) the fire goes and its light passes behind the bodies instead. */
export const PASS_FROM: readonly [number, number] = [0.8, 1.5]
/* How long the light takes to rise, to begin to fall and to be gone, in seconds of wall time without pauses, at every speed. */
export const PASS_RISE_S = 0.9
export const PASS_FALL_S = 1.5
export const PASS_S = 3.6
/* The front crosses the view in the same time: how wide it is and how far past the edges it starts and ends, as shares of the way across. */
export const FRONT_WIDTH = 0.42
export const FRONT_PAST = 0.3
/* Under reduced motion no front moves: this much of its light stands everywhere. */
export const CALM_SHARE = 0.6
/* Near blasts light the sky in full, one this many times its own size away hardly. */
export const PASS_REACH: readonly [number, number] = [0.6, 1.6]
/* A view that comes nearer to a blast takes on the rest of its light over about this long. */
export const PASS_NEARS_S = 0.6
/* A fire older than this when it is first met was not seen to begin: its light comes up over that time too. */
export const PASS_NEW_S = 0.1

/* The gas the front lights up on empty sky: its share of the pixels between the threads and along them, and how far that goes in steps of its ramp. */
export const GAS = [C.maroon, C.rust, C.ember] as const
export const GAS_BETWEEN = 0.05
export const GAS_ALONG = 0.65
export const GAS_HEAT = 2.1
/* The light it throws, and the glow round a blast whose star is in the view: strengths for the bloom, the glow's radius as a share of the half diagonal. */
export const FRONT_LIGHT = 0.09
export const STAR_LIGHT = 0.55
export const STAR_LIGHT_SHARE = 0.4

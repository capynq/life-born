import { C } from './palette'

/* A swarmed star seen close (W5, world-sim design 11.5). Its disc dims by DISC_DIM x the share (relative to DISC_FULL) and its temperature moves toward DISC_TEMP_K, a deep red; collectors cross it as dark specks in TRANSIT_LANES orbit lanes (straight chords tilted up to TRANSIT_TILT, off the centre by up to TRANSIT_OFFSET of the radius), TRANSIT_MAX specks at a full swarm, spaced along their lane and moving at TRANSIT_SPEED[0] to TRANSIT_SPEED[1] radii a second of the civ clock, one pixel across below TRANSIT_WIDE_R and two above. Behind them the swarm's own screen: VEIL x the share (relative to DISC_FULL) of the disc's pixels are dark, in ordered dither. From DARK_FROM on the star is a dark sphere: its face DARK_FACE with a dithered DARK_SHADE, a red rim on the outer DARK_RIM of the radius that grows brighter to the edge, and pinpricks of leaked light (DARK_PRICKS a pixel, fewer as the swarm closes), each blinking as collectors pass. */
export const DISC_DIM = 0.95
export const DISC_FULL = 0.9
export const DISC_TEMP_K = 1500
export const TRANSIT_MAX = 260
export const TRANSIT_LANES = 7
export const TRANSIT_OFFSET = 0.7
export const TRANSIT_SPEED: readonly [number, number] = [0.025, 0.07]
export const TRANSIT_TILT = 0.6
export const TRANSIT_WIDE_R = 40
export const TRANSIT_INK = C.void
export const VEIL = 0.4
export const DARK_FROM = 0.9
export const DARK_FACE = C.void
export const DARK_SHADE = C.maroon
export const DARK_SHADE_DENSITY = 0.12
export const DARK_RIM = 0.07
export const DARK_RIM_INKS: readonly number[] = [C.maroon, C.starDeepRed, C.starRed]
export const DARK_RIM_GLOW = 0.25
export const DARK_PRICKS = 0.006
export const DARK_PRICK_INKS: readonly number[] = [C.starOrange, C.starYellow]
export const DARK_PRICK_GLOW = 0.5
export const DARK_PRICK_BLINK = 0.6

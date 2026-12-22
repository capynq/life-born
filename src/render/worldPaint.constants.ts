import { C } from './palette'

/* The Cities view keeps this share of the ground's own colour, the rest a dark blue: enough on the lit side to read as day under the towns. */
export const DIM_BG = [14, 18, 30] as const
export const DIM_KEEP = { day: 0.84, night: 0.5 } as const
/* The dimmed ground never takes one of these: some browns would, at the same brightness, and red there means war. */
export const WAR_REDS = [C.peach, C.starOrange, C.starRed, C.starDeepRed, C.ember, C.rust, C.maroon] as const

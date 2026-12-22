import { C } from './palette'

export const GIANT_TIER = 4

/* The tail of the head on the system view, in px: FROZEN_TAIL_PX beyond TAIL_FAR_AU, so a comet far out still reads as one and not as a planet's dot, and TAIL_PX (a giant's GIANT_TAIL_PX) more when fully awake. */
export const FROZEN_TAIL_PX = 3
export const TAIL_PX = 30
export const GIANT_TAIL_PX = 44
export const TAIL_FAR_AU = 20

/* The gas tail: its least half width, the slow sway toward its end, and its inks with the shares of its length where they change. */
export const GAS_WIDTH_PX = 0.9
export const GAS_SWAYS = 20
export const GAS_INKS: readonly number[] = [C.ice, C.cyan, C.teal]
export const GAS_KNEES: readonly number[] = [0.2, 0.55]

/* The dust tail: DUST_SHARE of the gas tail's length, widening by DUST_SPREAD and bent aside by DUST_BEND of its length at its end; it comes up from nothing as the comet's activity reaches DUST_FULL_ACT. */
export const DUST_SHARE = 0.8
export const DUST_SPREAD = 0.2
export const DUST_BEND = 0.3
export const DUST_WIDTH_LEAST = 0.6
export const DUST_FULL_ACT = 0.12
export const DUST_INKS: readonly number[] = [C.sand, C.rockyDust, C.rock]
export const DUST_KNEES: readonly number[] = [0.25, 0.6]
/* The share of a tail over which one ink dithers into the next. */
export const INK_BLEND = 0.08

/* The head: 1 px round its core, one more once the comet's activity passes HEAD_WAKE and one more on a giant. Its inks from the core out, whole and dimmed. */
export const HEAD_WAKE = 0.25
export const HEAD_INKS: readonly number[] = [C.white, C.ice, C.cyan]
export const HEAD_DIM_INKS: readonly number[] = [C.ice, C.teal, C.indigo]
export const GIANT_INKS: readonly number[] = [C.white, C.starPale, C.sand]
export const GIANT_DIM_INKS: readonly number[] = [C.sand, C.rockyDust, C.darkRock]
export const HEAD_FAINT_INK = C.steel
export const HEAD_GLOW = 0.22
export const HEAD_GLOW_WAKE = 0.4

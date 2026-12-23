import { C } from '../palette'

/* The waiting point: a drop of light a few pixels across in a corona of fine tongues that flow into it, with motes falling in from round about. */
export const POINT = { core: 2.1, breath: 0.35, hover: 0.8, breathRates: [0.42, 0.27, 0.16] } as const
export const CORONA = { reach: 13, lobe: 0.35, hover: 1.25, lean: 15, leanSharp: 34, tongues: 0.27, along: 0.2, flow: 0.05, turn: 0.012, power: 6, soft: 5.5, softHeat: 0.62 } as const
export const POINT_INKS: readonly number[] = [C.void, C.indigo, C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue, C.white]
export const POINT_GLOW = { radius: 21, strength: 0.95, breath: 0.2, hover: 0.5 } as const

/* How fast the waiting point's own time runs under reduced motion. */
export const CALM_RATE = 0.35

export const MOTES = { count: 26, from: [24, 84], lifeS: [4.5, 10], turns: [0.12, 0.5], tail: 9, tailStep: 0.011, fall: 1.7, end: 2, spin: 2 } as const
export const MOTE_INKS: readonly number[] = [C.navy, C.slate, C.steel, C.oceanShallow, C.starBlue, C.starWhiteBlue]

/* The press: the sky falls into the point, the nearest first; then a beat of dark. */
export const PULL = { reach: 460, power: 2.3, streak: 30, moteRush: 2.6, dimFrom: 0.72, swell: 0.3, brightIn: 70 } as const
export const PULL_INKS: readonly number[] = [C.steel, C.starBlue, C.starWhiteBlue]

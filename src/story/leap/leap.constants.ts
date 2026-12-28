import { hex } from '../base/math'

/* Cells a second a second on a world that pulls like Earth; how much of the difference between worlds is kept, and between what shares. A small world without a known mass is of stone, so many times as heavy as its size cubed. */
export const PULL = { earth: 264, keeps: 0.75, least: 0.24, most: 1.4, stone: 0.7 } as const

/* The leap: how fast up, less out of deep water, and for how many seconds a key held down keeps the pull away. Speeds are in cells a second: at least so fast under a push, `run` times as fast as he ran, turned so eagerly in the air. A ledge so much higher than his boots is still his. The end of the made ground holds him back softly, from so many seconds before it. */
export const LEAP = { rise: 73, wade: 0.82, hold: 0.22, stand: 50, run: 1.3, most: 92, steer: 2.6, ledge: 5, brake: 0.7 } as const

/* One leap after another: a press so many seconds early or late still counts, and on the beat it makes him faster than a key held down does. */
export const CHAIN = { early: 0.22, late: 0.14, rest: 0.05, held: 1.12, beat: 1.22, most: 108, over: 0.96 } as const

/* By mouse, here and on a station: how short a pull is none, how far it makes him bend, and how fast it can send him. */
export const DRAW = { least: 14, full: 60, most: 112 } as const

/* His knees at a landing: for how long, how hard a fall is a hard one, and how long one is told why he did not leap. */
export const KNEES = { s: 0.13, hard: 120, vain: 4 } as const

/* The sea bears him back: cells a second, and seconds at least and at most. Where to is looked for while he is out, so many cells a step. */
export const WASH = { pace: 85, least: 0.5, most: 1.8, ring: 0.16, looks: 9000 } as const

/* While he flies one sees where he will be so many seconds on, and still for so long after he came down; on a rope the view stands that share of the way to what holds him. Never more than `side` and `deep` cells from him. */
export const EYE = { ahead: 1.15, still: 0.3, hung: 0.45, under: 0.8, side: 130, deep: 74 } as const

/* The pose in the air: above the one he goes up, below the other he comes down; in shares of the speed he left the ground with. */
export const RISES = 0.4
export const FALLS = -0.45

export const HOOP = hex('#ffc861')
export const DROP = { half: 6, least: 2.5, high: 90, a: 0.42 } as const

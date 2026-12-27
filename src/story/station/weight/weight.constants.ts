import type { Box, Spot } from '../plans/plan'

/* What a place weighs on whoever is there, in cells a second a second: nothing out on a hull, a little in rooms that still turn by themselves, all of it where a ring turns. */
export const WEIGHT = { none: 0, little: 16, full: 26 } as const
export type Weight = keyof typeof WEIGHT

/* What it weighs on him: outside, in its rooms, which part of those lies open and is as the outside, and what single rooms weigh `now`, whatever the others do. */
export interface Weighs { out: Weight; within: Weight; open?: Box; parts?: readonly { box: Box; now: Weight }[] }

/* A dark room, the lamp that goes out in it if it has one, and whether there is no air in it. */
export interface Dim { room: Box; lamp?: Spot; airless?: boolean }

/* His boots hold on to a hull: whoever leaps goes free of them, and only so near over it they draw him back, or in a room so near over its floor: a tap is a hop they end, a held leap gets away. `pace`: how fast he walks at each weight. */
export const BOOTS = { pull: 22, reach: 50, floor: 14, pace: { none: 0.86, little: 0.92, full: 1 } } as const

/* Afloat: how far from straight up a key sends him, how hard he pushes himself off from what he floats by, how near that has to be, how much of his way a ceiling gives back and how much at least, and how long he takes to turn over once. `idles`: slower than that and with no key he hangs there for `hangsS`, and somebody comes for him. */
export const AFLOAT = { lean: 1.22, off: 40, near: 5, keys: 0.8, back: 0.3, least: 6, turnS: 4.5, idles: 6, hangsS: 6 } as const

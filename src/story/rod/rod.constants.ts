import type { RGB } from '../base/math'
import type { Place } from '../gear/pieces.constants'

export const ROD = 'rod'
export const ROD_PLACE: Place = 'belt3'

/* The light of it: its heart, its body, and what is left of it. */
export const VOLT = { core: [250, 246, 255], own: [176, 158, 255], rim: [104, 92, 232], dim: [62, 58, 128] } as const satisfies Record<string, RGB>
/* What it is made of. */
export const STAFF = { wood: [104, 70, 52], shade: [62, 42, 44], coil: [214, 132, 78], dull: [116, 78, 66], tip: [224, 230, 240], dark: [22, 16, 28] } as const satisfies Record<string, RGB>

/* Its light, a whole one is 1: what a tap and a full blow take, and how many seconds it needs to fill in the dark, by a sun, and in a storm. */
export const CHARGE = { tap: 0.2, full: 0.5, dark: 42, sun: 13, storm: 5 } as const
/* From when on a blow stands for one that was wound up, and how strong a tap is. */
export const BLOW = { ripe: 0.98, least: 0.34, rest: 0.22, kicks: 0.3 } as const
/* How far it finds something: ahead, within an angle whose cosine this is, and all about him; iron counts so much nearer, wood so much farther; a place beside the way he looks so much farther. */
export const SEEK = { reach: 62, cone: 0.76, about: 18, draws: 12, aside: 2.2, poor: 34, ground: 26, water: 56, step: 4 } as const
/* How fast he turns with it, in radians a second. */
export const TURNS = 7

/* A spark leaps on: after so many seconds, so far, so often, and how much of it is left each time; wood counts so much farther. One that strikes metal nearer to him than this strikes him too. */
export const LEAPS = { s: 0.075, far: 48, most: 3, left: 0.8, poor: 22, back: 13, scares: 95 } as const
/* Over water: how far, from cell to cell of its net, how many cells a second, and a tap so much less. */
export const FLOOD = { far: 84, step: 5, pace: 130, tap: 0.5, fades: 0.35 } as const
/* How long a bolt is seen and its light on the land lasts, how wide it is and how much wider it lifts the dark; for calm eyes longer, and there it is brightest after `breath` of its time, less wide and never more than `calmMuch`, however many there are. */
export const BOLT = { s: 0.26, calm: 0.7, light: 0.42, calmLight: 2.2, r: 74, lifts: 2.1, breath: 0.4, calmLifts: 1.2, calmMuch: 0.28 } as const
/* Below this strength the living only take fright. */
export const STUNS = 0.5
/* How long he lies there himself: after a tap and after a whole blow. */
export const FELLED = { least: 0.7, most: 2.2 } as const

import { C } from '../palette'

/* The looks of the rare stars (LB-144). Lengths are in radii of the star unless they say otherwise. */

/* The polar lights of a brown dwarf: how wide a crown stands, where its foot is, how tall its rays are and how fast they shift; its inks from the foot up. */
export const CROWN = { fromPx: 14, half: 0.42, foot: 0.88, arc: 0.06, least: 0.05, more: 0.14, waves: 9, pace: 0.12, strength: 1.05, fall: 1.4, hot: 0.82, warm: 0.4, salt: 21 } as const
export const CROWN_INKS = [C.indigo, C.teal, C.cyan] as const

/* A mark comes and goes in this many seconds. */
export const MARK_EASE_S = 3
/* It comes in while its star's disc on screen grows from the first radius to the second (px). */
export const MARK_FULL_PX = [1.2, 2.4] as const
/* A mark that covers this many pixels is kept and painted anew over so many frames; how far it may slide, how far its parts may move (px) and by how much it may grow and dim before that, how many are kept, after how many frames unseen one is let go, and the brushes there are. */
export const MARK_LAYER = { fromPx: 300, frames: 12, pad: 8, moved: 0.5, grown: 1, dimmed: 0.06, kept: 256, rest: 120, slots: 8 } as const
/* The noise all of them share: a square sheet that joins at its edges, its first cells and how often they are halved, and the points made a frame. */
export const NOISE = { size: 256, cells: 16, octaves: 4, seed: 40961, slice: 2000 } as const

/* The gas disc of a star flattened by its spin, seen nearly edge on: its inner and outer edge, how open and how leant it is, how tightly its arm winds, its turn in seconds, how fast it thins, the share its arm and its grain leave, the points of noise a radius, and the share of its size it has from afar. */
export const GAS_DISC = { inner: 1.5, outer: 3.6, open: 0.13, lean: [0.12, 0.3], wind: 7, turn: 46, thin: 1.5, core: 0.95, rest: 0.1, arm: 0.55, grain: 0.62, gain: 9.2, grainPoints: 44, light: 0.1, far: 0.6, salt: 31 } as const
export const GAS_DISC_INKS = [C.abyss, C.plum, C.maroon, C.violet, C.orchid, C.peach, C.starPale] as const

/* As its disc comes in, up to this much of it, a star changes from its round face to its flat one. */
export const FLATTENS_BY = 0.8

/* The soot of a carbon giant: the way between two shells, how much wider than tall they are, where in it the crest stands and how steeply it rises and falls, where they start and end, over how far they thin, how much they waver, the seconds a shell takes to reach the next one's place, and the share of all this that they have from afar. */
export const SHELLS = { gap: 1.03, wide: 1.15, crest: 0.72, rise: 2.6, fall: 22, from: 0.9, to: 7.2, endFrom: 5.2, thin: 3.3, thinFrom: 1.17, warp: 0.16, pace: 26, gain: 1.15, floor: 0.05, least: 0.28, salt: 32 } as const
/* Shells closer together than so many pixels blur into one haze, of this density. */
export const SHELL_BLUR = { fromPx: 2.5, toPx: 5, mean: 0.34 } as const
/* How torn a shell is, and its threads: the least and the more of each, and the points of noise round a lap and a radius. */
export const SHELL_TORN = { least: 0.34, more: 0.66, from: 0.36, to: 0.58, round: 512, out: 26 } as const
export const SHELL_THREAD = { least: 0.65, more: 0.7, round: 256, out: 211 } as const
/* A partner stands on the crest of the spiral it winds, up to so far out. */
export const PARTNER_AT = 3
export const SHELL_INKS = [C.crust, C.crust, C.maroon, C.maroon, C.darkRock, C.rust, C.ember, C.peach] as const
/* Its own light behind them is dimmer than a plain giant's, and it reddens as its soot thickens from the first share to the second. */
export const SOOT_LIGHT = 0.6
export const SOOT_REDDENS = [0.25, 0.75] as const

/* The bow of a star flung out: how far ahead it stands, how far round it reaches (radians) and fades, its skin inside and outside, its waver, its light and its flow, in points of noise a second, and how far from its nose its two sides become one, and the share of its size it has from afar. */
export const BOW_LOOK = { ahead: 2.7, round: 2.3, fadeFrom: 1.7, fade: 0.75, from: 0.5, to: 1.16, inside: 7, outside: 26, waver: 0.05, waverPoints: 80, gain: 1.3, floor: 0.09, light: 0.12, flow: 3, across: 352, along: 24, least: 0.12, more: 1.7, tornFrom: 0.25, tornTo: 0.75, nose: 0.3, reach: 8, far: 0.55, salt: 33 } as const
/* The gas within that a hot star lights: from which mass, where it stands, how thin it is and how far round. */
export const BOW_HOT = { fromSuns: 2, at: 0.66, thin: 6, gain: 0.95, floor: 0.06, round: [1.2, 2.1] } as const
export const BOW_INKS = [C.crust, C.maroon, C.rust, C.ember, C.peach, C.starYellow, C.starPale] as const
export const BOW_HOT_INKS = [C.abyss, C.indigo, C.teal, C.cyan] as const

/* The dust of a struck world along its path before its sun: the lane's lean, bend and place, its length, the seconds a clump takes for a lap, the most of the sun's light it hides, from which radius to which (px) it thickens before a small sun and from what share, how it is torn, the share of its length it has from afar, and its small rocks. */
export const WORLD_DUST = { lean: 0.17, bend: 0.041, low: 0.087, span: 7.4, tall: 1.3, ends: 0.9, lap: 95, hides: 0.2, faint: 0.07, over: 2.65, small: [3, 6, 0.62], away: 6, far: 0.58, salt: 34 } as const
export const DUST_TORN = { least: 0.15, more: 1.7, from: 0.3, to: 0.68, along: 49, across: 123, lane: 0.2, thin: 5.1, laneAlong: 82, laneAcross: 368 } as const
/* How thick the dust lies is worked out at every so many pixels of a row, one more for each so many pixels of the sun's radius. */
export const DUST_STEP = { perPx: 20, most: 8 } as const
/* Its fine threads, seen only near by: how much they add or take, and the points of noise a radius. */
export const DUST_FRAY = { deep: 0.5, along: 260, across: 900 } as const
export const DUST_ROCKS = { count: 44, fromPx: 16, spread: 0.52, back: 0.65, ahead: 0.22, least: 0.02, more: 0.078, small: 4, corners: 7, chipped: 0.42, rim: 0.86 } as const
/* Its clumps: the place on the lap, the width, the length of the tail and the weight. */
export const DUST_CLUMPS = [[0.05, 0.24, 0.74, 0.75], [0.36, 0.37, 1, 1.35], [0.55, 0.17, 0.43, 0.95], [0.71, 0.26, 0.87, 0.75]] as const
export const DUST_OVER_INKS = [C.starOrange, C.ember, C.rust, C.maroon, C.crust, C.crust] as const
export const DUST_AWAY_INKS = [C.crust, C.maroon, C.rust, C.darkRock, C.ember, C.desert] as const
export const ROCK_OVER_INKS = [C.void, C.crust] as const
export const ROCK_AWAY_INKS = [C.abyss, C.rock, C.sand] as const

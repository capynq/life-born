import { C } from '../palette'

/* What happens on a world looked at (LB-142): storms, lightning, plumes, polar lights and meteors. Times are seconds of the clouds' own clock (relief/cloudClock.ts), angles radians, sizes shares of the globe's radius unless they say pixels. */

export const SALT = { storm: 0x51a7, track: 0x2c93, deck: 0x7d11, bolt: 0x3be9, cell: 0x4f05, vent: 0x6a2d, blow: 0x19c4, pole: 0x5e71, curtain: 0x33d8, meteor: 0x28bf } as const

/* The least radius of a globe, in pixels, from which each is drawn. */
export const FROM_R = { storm: 14, oval: 26, bolt: 10, plume: 9, aurora: 8, meteor: 30 } as const

/* A storm over warm water. A world keeps so many places for one; each is taken for `life` seconds out of every `every`, if warm water is found for it. */
export const SEA = { every: 300, life: 280, step: 4, tries: 24, places: { ocean: 3, land: 2 } } as const
/* A storm feeds on open sea, by the sea's own warmth in its climate: at `coldK`, just under freezing, it wastes at its worst and from `hotK` it grows at its best, so the barely open seas of a cold world raise weak storms. It is born this far from the equator, with open sea `about` it, on a world where at least `leastShare` of the globe can feed one. */
export const WARM = { coldK: 268.5, hotK: 278, bornFrom: 0.14, bornTo: 0.36, about: 0.09, leastShare: 0.01 } as const
/* Its way: along with the clouds at this share of their pace, and toward the pole faster and faster; how much either sways. */
export const WAY = { with: 0.62, pole: 0.0004, poleMore: 0.0000135, sway: 0.0016, swayS: 70 } as const
/* What a second does to its strength over warm water, over cold water and over land; what it is born with, and the seconds over which it dies away before its end or the ice. */
export const GROW = { warm: 0.028, cold: -0.012, land: -0.03, first: 0.02, last: 24 } as const
export const SEA_SIZE = { least: 0.45, from: 0.25, more: 0.1 } as const
/* One turn takes this long; the edge is worn back by up to `wear` as it weakens, and is broken up over `edge`. */
export const TURN_S = 26
export const FORM = { size: 96, kinds: 4, rowsAStep: 6, winding: 4.2, lumps: 3.1, arms: 3, second: 0.72, soft: 0.12, eye: 0.06, wall: 0.16, core: 0.36, wear: 0.72, edge: 0.3 } as const
/* Its light: as the clouds', with its own slopes, and how much darker the low cloud between its arms is, as far out as it lies. */
export const STORM_LIGHT = { least: 0.24, sun: 0.68, lean: 0.5, thick: 0.24, low: 0.3, lowTo: 0.34, dither: 0.7 } as const
export const EYE_INK = C.oceanMid
export const STORM_NIGHT = { thin: C.navy, thick: C.slate, from: 0.74 } as const

/* A giant's ovals turn: the part of one that is painted anew (a share of its reach, fading out from the first to the second), how long a turn takes, and how strong its streaks are along the deck's tones. An oval smaller than `leastPx` high stays as it is. */
export const OVAL = { solid: 0.66, to: 0.84, turnS: 46, winding: 5.5, streaks: 0.34, lobes: 3, broken: 1.4, leastPx: 3.5, calm: 0.294 } as const
/* The young storms of a giant: so many places for one, by its kind, each taken for `life` of every `every` seconds. One boils up small and white, is drawn out by the winds along its lane, and thins away. */
export const SPOTS = { gas: 4, hot: 2, ice: 2, every: 150, life: 125, within: 0.95, clear: 1.4, apart: 1.25, tries: 12, grows: 0.2, fades: 0.4, small: 0.03, tall: 0.07, long: 1.3, longer: 3.4, edge: 0.5, wake: 0.3 } as const

/* Lightning. A whole globe flashes at most once in a slot, in one of its thunderclouds, begun no later than `jitter` into it, so any two flashes begin at least slotS - jitter apart: never more than three in any second, however many storms stand side by side. It is restless for some spans of `spanS` and calm the rest. A flash comes up at once and dies away, and lights a small ragged patch of its cloud from within. */
export const BOLT = { slotS: 0.6, jitter: 0.24, chance: 0.5, spanS: 7, restless: 0.7, lastS: 0.3, from: 0.034, more: 0.036, mostPx: 13, night: -0.08, parts: 3, apart: 0.55, glow: 0.32, leastPower: 0.3 } as const
export const BOLT_INKS = [C.slate, C.steel, C.haze, C.mist] as const
export const BOLT_LIGHT = [0.5, 0.6, 1] as const
/* Thunderclouds beside the storms, over a world with at least `liquid` of it open water: places that ride with the clouds, this far from the equator, this far apart, and only where the cloud over them stands at least so thick. */
export const CELLS = { count: 14, within: 0.75, apart: 0.24, thick: 26, liquid: 0.02 } as const

/* Volcanoes: how many a world has at most, how long one is quiet and at work, and its glow. */
export const VENT = { most: 2, every: 190, works: 0.62, rises: 12, glow: 0.42, tidal: 1.6, tidalWithinX: 0.32, tidalHeavier: 3, hotFrom: 0.5 } as const
/* The plume over a world with air: its column's height and the trail of ash the wind draws from it: its length, width at the vent and at its end, meander, and how fast it streams. */
export const ASH = { high: 0.05, long: 0.5, from: 0.014, to: 0.1, sway: 0.05, pace: 0.02, lumps: 15, thick: 1.5, broken: 0.75, steam: 0.07 } as const
export const ASH_DAY = [C.crust, C.darkRock, C.rockyDust, C.rock] as const
export const ASH_STEAM = C.haze
export const ASH_NIGHT = C.deep
/* The fountain over an airless one: how high and wide it falls, its grains, and how long one is in flight. */
export const FOUNTAIN = { high: 0.17, spread: 0.95, grains: 1100, perR: 7, flightS: 9 } as const
export const FOUNTAIN_INKS = { day: [C.haze, C.steel, C.rockyDust], night: [C.steel, C.slate, C.darkRock] } as const
export const VENT_INKS = [C.lava, C.starDeepRed, C.maroon] as const

/* Polar lights: an oval about each magnetic pole, which stands off the pole of the spin by so much. Its reach and height grow with their strength. */
export const POLAR = { offFrom: 0.05, offMore: 0.16, reach: 0.34, wider: 0.12, folds: 0.03, high: 0.07, higher: 0.13, dusk: 0.16, full: -0.12, least: 0.12, gain: 1.75, lowTo: 0.2, midTo: 0.6, thread: 4, unseen: 0.05, glow: 0.17, perPx: 1.15 } as const
/* What each kind of air shines in, from faint to bright: the hem of the curtain, its middle and its top. */
export const POLAR_INKS = {
  breath: [[C.taiga, C.jungle, C.forest, C.grass], [C.navy, C.indigo, C.teal, C.cyan], [C.deep, C.indigo, C.indigo, C.violet]],
  plain: [[C.navy, C.indigo, C.teal, C.cyan], [C.navy, C.indigo, C.indigo, C.teal], [C.deep, C.plum, C.plum, C.violet]],
  giant: [[C.plum, C.plum, C.violet, C.orchid], [C.navy, C.plum, C.plum, C.violet], [C.deep, C.indigo, C.indigo, C.plum]],
} as const
export const POLAR_LIGHT = { breath: [0.35, 1, 0.55], plain: [0.3, 0.7, 0.9], giant: [0.75, 0.4, 0.9] } as const
/* How a star blows: a young one hard, an old one gently, and a flare adds this much. */
export const WIND = { least: 0.4, young: 0.6, calmsS: 700, flare: 0.5 } as const
/* A flare is felt for `felt` steps of `stepS`. */
export const FLARE = { felt: 9, stepS: 0.7 } as const
/* The field that gathers the wind at the poles: none under so many Earths, and a share of it where tides hold the spin. The lights' strength is told in so many `steps`. */
export const FIELD = { leastEarths: 0.2, locked: 0.6, steps: 50 } as const
/* After its surface has changed, what happens on a world comes up over this many seconds. */
export const CHANGE_S = 6

/* Meteors: one in every so many seconds over the half of the world in view, more often while it is young or its system has a belt. */
export const METEOR = { everyS: 22, young: 2.5, belt: 1.6, lastS: 0.55, long: 0.13, longer: 0.12, tail: 0.5, night: -0.16, within: 0.86 } as const
export const METEOR_INKS = [C.mist, C.haze, C.steel, C.slate] as const

/* How many steps a second each of them moves on in on a card's small globe, which is drawn again only for those in view. */
export const STEPS_S = { storm: 6, oval: 2, spot: 2, vent: 5, aurora: 5, meteor: 12, change: 8, flash: 4 } as const

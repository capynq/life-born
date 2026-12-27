import type { RGB } from '../base/math'
import { BEASTLY } from '../hands/things/strewn'

/* How many worlds have hunters at all, and how many of those hunt alone. */
export const LOTS = { some: 0.75, alone: 0.5 } as const

/* Kin of the world's own beasts and yet not the same: their coat darker and colder and never brighter than `most`, long and lean and low, with sharp ears and a tail to steer by. */
export const KIN = { dark: 0.6, mark: 0.5, belly: 0.74, most: 118, low: 0.9, long: 1.3, neck: 0.95, slim: 0.8, deep: 0.92, thin: 0.84, ear: 1.3 } as const

/* What their eyes throw back of a light, for each world another. */
export const EYES: readonly RGB[] = [[255, 208, 96], [150, 255, 176], [140, 226, 255], [255, 156, 120], [226, 186, 255]]

/* Where a den lies: so far from her, from every fire and from a herd's home, on ground as even as that. */
export const DEN = { ship: 112, hearth: 100, herd: 62, tries: 90, r: 15, even: 6, wakes: 27, shies: 15, back: 46, beside: 15, fades: 80, most: 60, every: 5.4 } as const

/* How finely the ground is looked over for what lies on one piece of land. */
export const REACH = { square: 5 } as const

/* A place they do not go into, by what holds them off; `torch`: so far they stay from him who bears one; `friend`: a beast that knows him stands so near. */
export const BARS = { ship: 46, hearth: 58, house: 62, brand: 34, torch: 64, friend: 27, clear: 5, rides: 22 } as const

/* Him: they draw in on a ring about him from `far` to `near` in `in` seconds, freeze where he looks at them, and one comes on where he does not. */
export const STALK = {
  far: 76, near: 46, in: 16, least: 13, out: 42, rest: 5.5, wary: 2.6, faces: 0.62, sees: 84, behind: 1.95, turned: 1.05, from: 62, slow: 30,
  creeps: 15, late: 9, leaps: 27, misses: 3, most: 95, lost: 45, spread: 0.95, stirs: 0.5, bold: 26, stands: 6, settles: 6,
} as const

/* The leap: it crouches so long over the place it has chosen, is in the air so long, goes so far past it, and stands open so long. Within `catch` cells of where it comes down it has him. Its haunches sway from side to side before it, so far and so fast. */
export const LEAP = { winds: 0.78, air: 0.45, rises: 52, past: 6, most: 38, open: 1.25, catch: 6.5, slows: 5, minds: 12, leads: 0.8, sways: 0.16, beats: 24 } as const

/* How much of its pluck each thing takes; at 0 they give it up. */
export const PLUCK = { all: 3, push: 1.5, shock: 2, heat: 1.6, water: 0.6, spark: 0.4, rope: 1.1, watch: 0.34, miss: 1, faced: 0.12, barred: 0.03 } as const

/* The nights: what they go after, by lot; the share of nights they stay at home; and how many nights they rest after they were driven off, after a leap that caught him, and once they were fed. */
export const NIGHTS = { him: 0.52, herd: 0.3, village: 0.24, none: 0.22, beaten: 2, caught: 1, fed: 1, wakes: 0.14 } as const

/* A herd: from how far they watch it, for how long, from where one rushes, how long, how often it brings one down and how fast it goes then beside the one it is after, and how long it stands over it. `him`: so near he may not be; `much`: how much a herd minds one. */
export const RAID = { far: 70, waits: [7, 13], from: 48, creeps: 13, rush: 5, wins: 0.35, faster: 1.3, slower: 0.97, catch: 7, eats: 12, him: 36, least: 4, most: 80, much: 1.1, reach: 620, slinks: 0.62 } as const

/* A village: so far beyond its last house they go round, and so long. */
export const PROWL = { out: 32, most: 70, pace: 0.5, on: 5, held: 1.6, pen: 24 } as const

/* The two who watch by night, with a brand: from how far they see one, how near they come to it, and how one after another the others go in. */
export const WATCH = { many: 2, sees: 74, near: 25, waves: 34, in: [0.25, 0.85], walks: 26, stands: 12, out: 14 } as const

/* Food draws them from so far off, by day from the den; so near he may stand; how often a pack is fed before the first of it goes with him; how long one eats. */
export const FED = { every: 0.3, night: 92, day: 60, shy: 14, needs: 4, eats: 4.2, slow: 7, hurry: 1.6, beside: 21, runs: 60, lights: 14 } as const

/* The numbers under which a world remembers how often a pack was fed. */
export const KEPT = { fed: BEASTLY * 5, spot: 2000 } as const

/* What a leap that caught him costs: how long he lies, and how much of his air is gone; never the last of it. */
export const CAUGHT = { lies: 0.35, air: 0.07, least: 0.12 } as const

/* On the end of a line: how much it is worth beside other things; so long it is drawn along or till it is so near, so long it braces itself and so hard it leans away, before the line snaps off it. */
export const PULLED = { worth: 0.7, up: 0.7, gets: 1.5, drags: 0.55, near: 54, braces: 0.7, leans: 60 } as const

/* She has flown on: so many seconds one may still see those of the ground before. */
export const RIM = { most: 40 } as const

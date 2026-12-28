import type { RGB } from '../base/math'
import { GLOBE_MOST } from '../globes/globes.constants'

/* How long she is on the ground, and how high she hangs over it before she sets down. */
export const SHIP = { len: 62, hover: 24, leg: 9, shade: 14, sway: 1.2, swayPace: 1.3 } as const

/* What her engines give over the ground, in cells and seconds; `dips` is how she says that there is no shore to come down on; `unseen` is so far beyond the picture. */
export const LOW = { push: 150, fast: 110, gentle: 60, ease: 1.5, gain: 3, idle: 1.7, drag: 1.1, turn: 2.2, near: 2, slow: 9, free: 6, burns: 0.1, dips: 60, unseen: 24, rim: { x: 44, top: 64, foot: 44 } } as const

/* How soon over a new ground she looks for a shore to set down on, and how often from then on, in seconds. */
export const LANDFALL = { first: 0.3, every: 2 } as const

/* The way down and up, 0 out in space to 1 over the ground. `wait` is as far as she goes before the ground is made; `dusk` is how many seconds it takes to grow dark where nothing may rush by. */
export const FALL = { down: 0.34, up: 0.42, wait: 0.05, turn: 0.6, rest: 14, dusk: 0.8 } as const

/* From one place of a world to another she goes no higher than over its cloud: so far of the way up, so many seconds along it, how fast it runs by below her and how soon it slows, and how quickly she turns to where she goes. `free` is where the ground alone is seen again. */
export const HOP = { over: 0.45, glide: 1.1, fast: 300, slows: 1.6, turn: 2, free: 0.62 } as const

/* What must not leap on the way: the seconds in which the cloud closes for a hop and the air grows hot, how soon she stops sliding over the disc, and how soon she comes round to where the ground is. */
export const SOFTLY = { shut: 0.35, hot: 0.3, stops: 4, aims: 5 } as const

/* The world as it swells under her: what lies before it passes from `parts` on, and its picture is asked for anew each time it has grown by `step`, up to `most`, and `deep` is its size when the clouds take it. */
export const FACE = { most: GLOBE_MOST, step: 1.4, slack: 1.15, deep: 1100, far: 0.42, parts: 0.24 } as const
/* Where she rises from the far side of a world: so near to the rim of its disc, in its radii. */
export const LIMB = 0.92

/* The world is as large as it grows this far of the way down. */
export const SWELLS = 0.68

/* Its rim flees out of the picture on this stretch of the way, before the ground is seen, and so many cells farther than its corner. `room`: the ground is held in the picture's sides once it is so much larger than that. */
export const FLEES = { from: 0.16, by: 0.455, over: 8, room: 60 } as const

/* How the pilot is hit by a click: half as wide, from under his boots to over his head. */
export const BODY_AT = { half: 7, under: -3, top: 20 } as const

/* The way from the ladder to the ground, and how long he climbs. One who pushes toward it is drawn in from a little farther. Stepping out he comes `down` it from as high as he can be seen, at so many cells a second; over `leaps` he can leap from it with a cloth that bears him. */
export const LADDER = { row: 13, out: { col: 2, row: 9 }, open: 0.75, climb: 1.5, pace: 20, seen: 0.7, near: 5, draws: 9, from: 14, down: 12, leaps: 4 } as const

/* He does not walk through her: this far from her middle, but for the way to the ladder. */
export const ROUND = { r: 15, lane: 5, from: 6 } as const

/* Pushing against her hull for so many seconds, from so near, is meant as going aboard. */
export const PUSHES = { s: 0.25, slack: 3 } as const

/* A button held this long leads him; before that it was a click. */
export const LEAD_S = 0.25

export const LASTS = { print: 26, ring: 1.6, prints: 160, soak: 16 } as const

/* Where water was poured on dry ground: how far it runs, in how many seconds, and what comes up in it if it was alive, one after another. */
export const SOAK: { r: number; flat: number; runs: number; dark: number; each: number; sprouts: readonly (readonly [number, number])[]; ink: RGB; gleam: RGB; stem: RGB; leaf: RGB } = { r: 12, flat: 0.55, runs: 0.35, dark: 0.5, ink: [30, 38, 66], gleam: [150, 212, 236], sprouts: [[0, 0], [-6, 1], [5, 2], [-3, -3], [4, -3], [8, -1], [-8, -1]], each: 0.35, stem: [58, 146, 96], leaf: [166, 226, 118] }

/* How her weight swings on her legs. */
export const LEAN = { most: 0.34, pull: 46, drag: 5.5, calm: 1.6 } as const

export const SPRAY: readonly RGB[] = [[214, 238, 246], [226, 242, 250]]
/* What comes off the boots in the water of a dead world. */
export const SPORES: RGB = [150, 214, 130]

/* Her engines held to the ground: how wide about her shadow a press is meant for it, after how long, how high she stands then and how fast she goes; below which height their heat is felt and over how much it grows to all of it, and how far it reaches. */
export const FIRE = { under: 20, after: 0.25, high: 9, fast: 46, from: 20, over: 8, reach: 15 } as const

/* When a ground is made anew: from this rung of life on it is green by itself, by so many kelvin, and in how long it shows. */
export const RENEW = { rung: 6, warm: 8, fade: 1.6 } as const

/* How long the dark of a fall takes to clear, in seconds. */
export const DOOR_S = 0.45

/* A world that is no more grows dark in so many seconds, and for so many he sees what became of it. */
export const LOST = { dark: 1.4, stays: 1.6 } as const

/* The signs of a world growing too hot show so many years before life there ends: patches dry out where life would be slowest to take them (of `SOON`'s 255), and the water draws back by so many cells at the very end. */
export const HEAT = { years: 6e8, patch: 300, ebb: 16, red: 1.28, green: 1.04, blue: 0.72 } as const

/* While she flies, waves and green are laid anew so many times less often: nobody looks at them. */
export const ALOFT = 5

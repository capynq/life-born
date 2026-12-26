import type { RGB } from '../../base/math'

/* How long the hatch takes to shut her in and one to fall asleep, how long the button is held before it is no click, and how far a sleep may reach in years. */
/* A sleep ends `brink` years before the world he lies on is lost; one laid down with less than `slack` more than that to go runs on. */
export const SLEEP = { falls: 1.05, deep: 0.94, hold: 0.22, years: 1e10, brink: 3e8, slack: 5e7 } as const

/* The wheel of days, in days a second: the first slow ones, then quicker, then only a slow swing of the shadows. `melt` is when the days run into one light, in seconds of sleep. Beside people they pass one by one again: so `slow`, and the light is clear after so many seconds. */
export const DAYS = { first: 0.1, quick: 0.5, from: 0.4, to: 4.4, swing: 0.055, melt: { from: 2, to: 7.4 }, haze: 0.6, home: 0.6, slow: 0.115, clears: 1.8 } as const

/* How the pictures of the sleep come over the ground and go again, how one gives way to the next, and how a world's own mats come and go in them, in seconds. */
export const OVER = { come: 0.5, go: 0.7, change: 1.1, clear: 0.55, mats: 2 } as const

/* How fast the green creeps out from the first steps in cells a second, asleep and when he wakes, and how far off none is seen any more. */
export const CREEP = { asleep: 130, awake: 900, all: 1300 } as const

/* The wood: seconds until it has come from where life began to the edge of the land, asleep and when he wakes; how much of that each tree needs; and how it lives on, some falling and some coming up again. */
export const WOOD = { asleep: 13, awake: 1.3, each: 0.34, falls: 0.74, most: 3 } as const

/* A village: seconds until all of it stands, asleep and when he wakes, and how long he still sleeps by it. */
export const HOMES = { asleep: 11, awake: 1.6, beat: 1.4 } as const

/* The tide in cells of the ground, how fast it comes and goes, and how the line of it wanders. */
export const TIDE = { most: 6, pace: 0.42, wander: 5 } as const

/* Below `none` kelvin the winters leave snow on the highest land, below `all` everywhere; it comes and goes at `pace`, and never leaves less than `lies` of itself. */
export const SNOW = { none: 292, all: 250, deep: 46, lies: 0.12, pace: 0.62, eager: 0.9, white: [232, 238, 246], share: 0.86 } as const satisfies Record<string, number | RGB>

/* Clouds that stream: how far they drift in a second awake and asleep, how long they are drawn, where shadow begins and where they are seen themselves. */
export const STREAM = { still: 1.8, asleep: 8, long: 0.1, high: 0.62, block: 8, rows: 4, half: 0.6, full: 0.67, wisp: 0.27, grain: 0.09, clear: 0.5 } as const

/* How much of the sun is left in the four kinds of air: clear, the edge of a cloud's shadow, the shadow, and a wisp of the cloud itself, which is laid over in white. */
export const AIR = { sun: [1, 0.72, 0.46, 1], white: 0.2, pale: [236, 240, 246] } as const

/* The clock on her sill runs so fast while he sleeps. */
export const CLOCK = 22

/* Her own small light: in her window, and how it breathes when he sleeps. */
export const WINDOW = { warm: [255, 204, 128], awake: 1, asleep: 0.42, breath: 0.06, pace: 0.9 } as const satisfies Record<string, number | RGB>

/* Moss on her: seconds of a green sleep until she is covered, and until she has shaken it off. */
export const MOSS = { grows: 22, sheds: 1.4, most: 1 } as const

/* A sleeper sees more of the land where life began: how much nearer it, and how far at most. */
export const DRIFT = { share: 0.4, col: 110, row: 60, eager: 0.45 } as const

/* The mark over her that is clicked to take off: how high it stands and how wide it is. */
export const MARK = { up: 52, r: 20 } as const

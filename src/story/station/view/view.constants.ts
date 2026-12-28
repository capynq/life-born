/* From outside: how far he may go from the middle of the picture before the view follows, in shares of the picture; from near it never has him further out than `keeps`. A thing `rim` cells outside it still counts as seen. */
export const EYES = { side: 0.36, up: 0.34, keeps: 0.44, eager: 1.6, lost: 2.4, rim: 24 } as const
/* On a place too large for one picture he comes to stand in the middle of it, so many cells from where he stepped out. */
export const ROAMS = { side: 0.05, up: 0.16, from: 30, over: 360 } as const

/* Inside one comes closer by a whole step: how large, how long that takes in seconds, and how the view goes with him through the rooms; `keeps`: no farther over or under the middle than this share of the picture. */
export const NEAR = { z: 2, overS: 0.7, eager: 2.6, follow: 0.72, keeps: 0.27 } as const
/* For eyes that want less motion one is there at once, and the picture before it fades in so many seconds. */
export const FADE_S = 0.4

/* The world behind, as the picture from outside has it: how large, where its middle stands from the station's, how little it moves with the view, and how much smaller it is when all of the station is seen. */
export const BEYOND = { r: 400, all: 0.56, x: 230, y: 545, slide: 0.45, sky: 0.12 } as const

/* How quickly the wall opens, in shares a second. */
export const WALL = { opens: 2.2 } as const

/* How much of the dark one sees: of the rooms, of their far ends, of what floats there, and of what floats outside in its own shade; and what no light has fallen on yet. */
export const DARK = { hull: 1, rooms: 1.55, ends: 2.1, loose: 2.3, scrap: 3.4, unseen: [5, 6, 12] } as const

/* The lamp over the mouth: how far before the hull it hangs, and how strong it falls on that and into the first room. */
export const MOUTH = { z: 14, hull: 1.9, open: 1.5, room: 1.2, roomR: 60 } as const

/* The lamp of the helmet on the hull outside. */
export const HELM = { r: 46, z: 12, a: 0.8, x: 5, y: -6, in: 1.35, inZ: 30 } as const

/* Seconds until it stands there once it is painted. */
export const SHOWS_S = 1.2

/* So many milliseconds of a frame are given to painting it beforehand. */
export const MAKES_MS = 2
/* And so many while she comes near to what is not there yet. */
export const HASTENS_MS = 4
/* And while the picture stands still and only waits for it. */
export const WAKES_MS = 5

/* The key that is meant hops so often, so high, in so many seconds, when he pressed the other one. */
export const HOP = { s: 0.9, times: 2, high: 7 } as const

/* How near a thing or his ship is to be offered, and how far over them and over him a hint stands. So near his ship its moving picture would cover her, and hangs so far under what he stands on. So near its mast's foot he can climb it. `sheet`: how much room a moving picture takes beside him and under him. */
export const CUE = { near: 80, work: 120, deed: 44, ship: 60, over: 14, him: 24, hang: 16, mast: 26, roof: 12, sheet: { w: 72, h: 62 } } as const

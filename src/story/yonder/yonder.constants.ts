import type { RGB } from '../base/math'

/* The cleft, in shares of what a leap from standing with the key held crosses on its world, and that in cells: too wide to step, well within a leap; the bay it opens into so far that nobody crosses it in one. `rim` is how far from the landing its near side runs, `begins` where the bay does, `opens` how round the bay is in shares of its size and `uneven` how much that varies; the two rows of islands begin at shares of a leap and of the bay (`isles`, `back`). */
export const CLEFT = { across: 0.8, bay: 2.3, between: 0.6, strays: 0.14, least: 40, most: 82, rim: 106, begins: 62, wanders: 26, ragged: 7, opens: 1.02, uneven: 0.34, isles: 0.75, back: 0.95 } as const

/* The brink wanders in long waves, less right before the landing; its teeth are so wide. */
export const WANDER = { long: 90, near: 60, least: 0.3, tooth: 7, turns: 1.6 } as const

/* So far from the brink nobody asks how far it is. */
export const DRY = 40

/* How deep it is, and its two ledges: how far down, how far out at most. */
export const DEEP = { floor: 118, ledges: [{ down: 17, out: 4.5 }, { down: 52, out: 10 }], least: 0.25, most: 1.3, uneven: 9 } as const

/* The last cells before the brink catch the light. */
export const LIP = 2.4

/* The islands of rock: how large, how ragged, how uneven one may be and what is left of that; `clear` of its size round it bears no stones. */
export const ISLE = { r: 15, last: 17, ragged: 0.2, most: 5, evens: 0.6, varies: 0.2, turns: 1.7, clear: 1.4 } as const

/* The land that rises where the cleft would lie in the sea: so far round the landing, from the brink and from the prints, with a ragged shore and wide bays round the landing; how wide its beach is, up to where it is wet and up to where it is sand, and how high and uneven the rock behind it. */
export const ROCK = { landing: 182, bays: 90, wide: 130, sides: 30, prints: 34, waves: 34, ragged: 16, beach: 16, wet: 3, sand: 9, high: 4, uneven: 1.6 } as const

/* A stone keeps so far from the brink and from the prints, beside its own size. */
export const STONE_FREE = { brink: 3, prints: 9 } as const

/* From these shares of the depth on the rock is a shade darker, to the last where nothing is seen; each edge is so ragged. */
export const DARKER = [0.1, 0.24, 0.42, 0.62] as const
export const RAGGED = 0.12
/* What light is left in each of those shades, on the way to the night down there, and the bands of the rock: how high one is, how much of it is darker and by how much. */
export const LIGHT = [0.7, 0.46, 0.26, 0.1] as const
export const NIGHT = [9, 8, 16] as const
export const BAND = { high: 11, dark: 1.4, by: 0.1, long: { every: 23, by: 3 }, short: { every: 7, by: 1.4 } } as const

/* As deep as this no foot stands: whoever is over it falls, and is caught by a ledge at `caught`. */
export const LOST = -8
export const CAUGHT = -46

/* From down there back to where he leapt from: seconds, how high the arch, and from which share of it on he goes sideways. */
export const FLING = { s: 1.05, arch: 62, aside: 0.2 } as const

/* What breaks off the edge under him: from so near, so often as he walks or stands, and how it falls; `slip` of them, from so far over him, when a ledge gives way. */
export const PEBBLE = { near: 9, walks: 8, often: 0.16, seldom: 1.5, looks: 0.1, fast: 16, pull: 120, most: 60, slip: 14, over: 14 } as const

/* The old prints: how far apart, how wide, how far they stray, and how far from the brink they end. */
export const TRAIL = { from: 34, stride: 10, half: 2, strays: 16, ends: 17, along: 78, low: 0.8, ink: [38, 26, 34] as RGB, a: 0.78, rim: [236, 226, 214] as RGB, rimA: 0.3 } as const

/* Islets off a shore: how many, how far from what is dry already, how large and how high. Every so many bears a rare stone and no iron. */
export const ISLETS = { most: 3, draws: 220, from: 52, to: 66, r: 15, high: 4, apart: 90, side: 60, top: 70, gem: 0.4 } as const

/* The form of an islet: its size varies so, and from the shore up come wet sand, sand, and rock. */
export const BEACH = { least: 0.776, varies: 0.42, turns: 1.8, steep: 1.7, rough: 0.7, wet: 0.24, sand: 0.5 } as const

/* The numbers of what lies there among the things of its ground. */
export const HOOPS_ID = 90
export const ISLET_ID = 60
export const LUMP_ID = 901

/* The gleaming lump bears some of his weight: with it in his arms the world pulls so much less. */
export const BUOYANT = 0.72

/* A print is looked at no nearer to him than this. */
export const PRINT = { near: 12, r: 5 } as const

/* An edge is one from so near, looked for so many ways round in steps of so many cells; a gap narrower than `least` is none. */
export const EDGE_SEEN = { ways: 16, near: 16, step: 4, least: 16 } as const

/* No iron lies so near to the old prints: nothing covers them. */
export const TRAIL_FREE = 26

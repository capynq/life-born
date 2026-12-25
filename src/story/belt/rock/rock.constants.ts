import type { RGB } from '../../base/math'

/* How ore answers a flame: how near its rim a press takes hold, how near his arm must be to its middle, or he to the foothold beside it, how soon a place gives way and how wide, how soon it is dark again, how far the light goes, and how near he is when the seam shows. */
export const SEAM = { takes: 9, near: 38, beside: 5, melt: 5, wide: 3.6, cools: 0.55, light: 66, shows: 74 } as const

/* The flame in his hand, cells a second: its most by hand, its own pace by the key and the one he can push it to, how near the seam it is drawn onto it. Faster than `clean` it tears the stone, though not while he is still setting it; so large a part torn and the lump breaks; so much of it open and the rest gives way. */
export const FLAME = { hand: 66, own: 17, pushed: 44, snap: 7, clean: 42, slow: 24, torn: 0.3, enough: 0.95, feels: 0.3, mildS: 0.6, sparks: 46 } as const

/* A lump that is free, and the small pieces of a broken one: cells a second as they leave, and how much faster each second the turning rock throws them; the light it keeps from its cut; from when on and how near he can take them, how heavy they are to him. */
export const PIECE = { up: 9, away: 12.5, aside: 5, spin: 0.7, shines: { x: 0, y: -12, z: 15, r: 40, c: [255, 206, 150] as RGB, a: 1.2 }, freeS: 0.9, reach: 17, heavy: 0.3, wide: 60, over: 24 } as const
export const BROKEN = { n: 3, up: [15, 27, 19], aside: [-36, 7, 40] } as const

/* What a whole lump is worth in small ones, and so many of either are seen at her side. */
export const WORTH = 3
export const SEEN = 6

/* A hook that sits badly: how near a press takes it, how fast it slides toward her and how near her it slips off, how long a flame needs to set it for good, and how far she rises and tips on one hook alone. */
export const HOOK = { takes: 11, near: 34, slides: 1.7, least: 12, setS: 1.1, cools: 0.35, lift: 30, tip: 0.2, eager: 0.9, dust: 16 } as const

/* The stone where a hook was dragged, the slab's crack, and a cut seam. */
export const DARK = { scar: [30, 26, 34] as RGB, crack: [12, 9, 16] as RGB, seam: [20, 12, 16] as RGB } as const

/* So far from where the ground ends he still finds a foothold. */
export const SURE = 12

/* The slab: how long it groans, in so many jerks, how much dust runs, and how it leaves; whoever stands on it is thrown so fast. */
export const SLAB = { groansS: 3.8, jerks: 4, dust: 42, opens: 3, up: 5, away: 9, aside: 5, spin: 0.16, toss: 44, grit: 30 } as const

/* Another rock that comes by: when the first one does and how long until the next, for how long it is seen before it touches and after, how fast it is, how large beside its own ground, where on the ground it touches as a share, and what it does: turns the rock, for so long, and throws off whoever does not hold on. */
export const PASSER = { firstS: 26, everyS: 70, comesS: 9, leavesS: 9, pace: 30, size: 0.2, at: 0.74, slope: 0.62, spin: 0.35, turns: 0.3, turnsS: 1.6, aside: 24, up: 32, grit: 46, warnsS: 4.2 } as const

/* Dust and grit: how long it lasts, how far it goes. */
export const GRIT = { least: 0.7, more: 1.3, pace: 15, most: 240 } as const
export const DUST: readonly RGB[] = [[150, 142, 150], [104, 98, 112], [196, 186, 184]]

/* The picture shakes by so many cells, for so long. */
export const SHAKE = { by: 1.6, dies: 4.5, turns: 34 } as const

/* The cord he hangs on: how soon it is tight, how hard and how fast it draws him home, slower the nearer it is, how it hangs. */
export const CORD = { eager: 7, pull: 2.6, pace: 92, least: 16, slows: 1.6, under: 14, over: 64, arc: 1, sags: 0.16, most: 16, ink: [112, 121, 150] as RGB, ship: { x: 24, y: 46 } } as const

/* From how near her foot he gets into her: beside it, and over or under it, for on one hook she rises. */
export const BOARDS = { beside: 14, high: 60 } as const

/* How near a thing is to be offered, and how far over it a hint stands. */
export const CUES = { near: 150, over: 26, him: 24, ship: 70, hauls: 96 } as const

/* The line on the ground, in cells and seconds. `reach`: how far he shoots; `far`: from a place with deep water all round. Nearer than `near` nothing fixed is ringed, nor anything loose nearer than `hand`. `misses`: how far the hook flies when there is nothing. */
export const LINE = { reach: 215, far: 330, near: 40, hand: 46, misses: 120, early: 0.3 } as const

/* Held, the rope draws him: `in` cells a second, `keen` times as fast when he pushes there too, `out` when he pushes away. `eases`: how fast the reel comes to that. `side`: how he throws himself round. `pull`: the share of this world's pull he feels on the rope, `falls` once he let go, and `lands` where the rope brought him all the way. `up`: how fast he leaves the ground, `hangs`: so much over its foot what holds him counts, so that he swings clear of the ground; both less on a rope shorter than `whole`. `least`: there he is, and is thrown up by `vaults` at the most, and for `over` seconds. */
export const RIDE = { in: 165, keen: 1.3, out: 46, eases: 7, side: 210, pull: 0.5, falls: 0.74, lands: 1.5, up: 66, hangs: 40, whole: 110, least: 17, vaults: 62, over: 0.16, most: 285, steer: 1.1, stuck: 1.1, wall: 96, hops: 72 } as const

/* Where he pushes for `s` seconds against deep water that has him cut off, or against a drop too high for his knees, he goes off the edge. */
export const EDGED = { s: 0.7, ahead: 9, slow: 8 } as const

/* Down again: faster than `least` he skids, and it holds him back by `holds`, in water by `wades`; over water faster than `skips` he goes on like a flat stone. */
export const SKID = { least: 64, ends: 40, holds: 205, wades: 420, skips: 100, falls: 210, keeps: 0.8, bounces: 0.55, up: 44, times: 5, over: 5 } as const

/* The things that come to him: how heavy he is against them, how fast the reel draws a thing without weight, how much each measure of weight takes from that and from his steps, how the ground holds a thing, and water. */
export const HAUL = { feet: 30, in: 190, weighs: 0.42, slows: 0.16, least: 13, holds: 330, floats: 45, step: 11, eases: 6 } as const

/* What is worth more to be ringed: the farther off the way he looks the less, `keys` while he pushes there; and how far off it is counts less the greater `even`, so that he may shoot past what is close by. */
export const AIM = { hz: 12, by: 4, keys: 6, even: 50, stays: 0.72, rays: 36, stride: 5, rise: 12, inland: 9, air: 3.5 } as const
export const WORTH = { isle: 0.62, shore: 0.85, tree: 1, stone: 0.9, ship: 1.7, soul: 0.3, load: 0.95, boat: 1, drift: 1.05, folk: 3.2 } as const

/* How heavy the things are, 1 is he. */
export const MASS = { ball: 0.3, iron: 1.1, small: 0.8, boat: 3.4, log: 4.2, lump: 6.5, soul: 0.9 } as const

/* Where the rope begins: so high over his feet. */
export const HAND = { up: 13, out: 4 } as const

/* What runs on the rope: how soon it is at its pace, how tight the rope has to be before he feels it, and how hard he is drawn along. */
export const STRUGGLE = { eases: 7, tight: 0.94, drags: 24 } as const

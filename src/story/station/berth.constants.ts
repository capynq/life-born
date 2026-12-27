/* Where the station goes from the middle of its world, in the world's radii. */
export const PLACE = { x: -1.23, y: -1.5 } as const

/* How near she comes, in the world's radii: from `far` on the view sinks to it, at `near` it is all there. Whoever only flies past, so many radii a second faster than it, sees none of that. */
export const APPROACH = { far: 1.05, near: 0.14, fast: 1.9, past: 4, eager: 1.8 } as const

/* So near to it, in the radii of its world, she is offered to go there: also from over all of that world. The ring of that has closed about its clamp when the view is `clamp` of the way there. */
export const OFFERS = { far: 3.2, edge: 16, over: 9, fades: 5, clamp: 0.7 } as const

/* So far from the world's middle, in its radii, reach the station and the way to it: no moon goes round nearer than that. */
export const TAKES = Math.hypot(PLACE.x, PLACE.y) + APPROACH.far

/* The map has drawn the view back this far when nothing of the view here is left. */
export const OUTWARD = 0.03

/* Space holds still about it: from where on, from where on wholly, and how fast she goes there, all in radii. */
export const CALM = { far: 1, near: 0.32, pace: 0.24 } as const

/* From here on it draws her in by itself, when she is this slow, in radii; how long that takes, and how far she has to leave before it does so again. Faster than `parts` she is on her way off. While he waits to step out, the view comes to her `haste` times as fast. */
export const CATCH = { at: 0.08, slow: 0.3, overS: 1.4, again: 0.17, parts: 0.02, haste: 5 } as const

/* How wide it is seen before one is near, in the radii of its world: just less than the least moon there, a yard just less than a large one, so that it is told from a star. Below `least` of its own cells only its lamp is seen. */
export const FAR_SIZE = { post: 0.29, great: 0.53, least: 0.003 } as const

/* How late, as a power of the way there, it outgrows its measure to be walked on. */
export const GREETS = 2

/* What a click for it takes in more than its hull, in cells of the picture, as it is small and moves. */
export const AIMED = 24

/* A great place rests small in the picture until she lies at it so many seconds; then the picture closes in, this soon, and what can be done there is shown from `shows` of that on. */
export const CLOSES = { after: 1, eager: 1.7, shift: 3, shows: 0.8 } as const

/* A yard is seen while it is so many cells wide: all of it, and nothing any more; then its sign stands for it. */
export const GRAIN = { all: 11, gone: 6 } as const

/* The map has drawn the view back this far when its lamp is no longer seen. */
export const LAMP_OUT = 0.2

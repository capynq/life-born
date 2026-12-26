/* Where the station goes from the middle of its world, in the world's radii. */
export const PLACE = { x: -1.23, y: -1.5 } as const

/* How near she comes, in the world's radii: from `far` on the view sinks to it, at `near` it is all there. Whoever only flies past, so many radii a second faster than it, sees none of that. */
export const APPROACH = { far: 1.05, near: 0.14, fast: 1.9, past: 4, eager: 1.8 } as const

/* The map has drawn the view back this far when nothing of the view here is left. */
export const OUTWARD = 0.03

/* Space holds still about it: from where on, from where on wholly, and how fast she goes there, all in radii. */
export const CALM = { far: 1, near: 0.32, pace: 0.24 } as const

/* From here on it draws her in by itself, when she is this slow, in radii; how long that takes, and how far she has to leave before it does so again. */
export const CATCH = { at: 0.08, slow: 0.3, overS: 1.4, again: 0.17 } as const

/* How large the station is seen before one is near: of its own cells, at the measure of one cell to a step of space. */
export const FAR_SIZE = { at: 0.05, power: 0.7, most: 0.16, least: 0.012 } as const

/* What a click for it takes in more than its hull, in cells of the picture, as it is small and moves. */
export const AIMED = 24

/* A great place rests small in the picture until she lies at it so many seconds; then the picture closes in, this soon. */
export const CLOSES = { after: 1, eager: 1.7, shift: 3 } as const

/* The map has drawn the view back this far when its lamp is no longer seen. */
export const LAMP_OUT = 0.2

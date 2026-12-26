/* How a village takes a rock that falls, in seconds from its first light: children see it and run first; `more` is how far they differ. */
export const FEAR = { child: { sees: 0.4, runs: 2.3 }, grown: { sees: 0.9, runs: 3.4 }, more: 1.1 } as const

/* Cells about the place nobody stays in, and how far they run; those within so many of a house that burns stand back. */
export const FLEES = { under: 135, off: 165, more: 34, by: 46, burning: 74, child: 46 } as const

/* Some stumble: how many, how long after they run, and for how long they lie. The blast throws down who is so near. */
export const FALLS = { share: 0.36, after: 0.7, more: 1.3, lies: 0.95, thrown: 1.5, near: 125 } as const

/* One stays by him and shows him the place, so near, until so many seconds before it is down. */
export const GUIDE = { near: 17, far: 330, leaves: 2.4 } as const

/* They look on for so long after it; dance for so long about him who turned it away; and come so near to what it left. */
export const AFTER = { looks: 11, dances: 14, about: 32, hero: 15 } as const

/* So near to a wall nobody stops to look, and so far from it he steps first. */
export const WALLS = { near: 3, off: 13 } as const

/* A village and the last he did to it: asked for so many times a second; their doors stay shut so many seconds and they come out one after the other within `more`; harm is told of for so many years. */
export const REGARD = { asks: 0.4, shut: 40, more: 6, years: 60 } as const

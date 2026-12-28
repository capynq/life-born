import type { RGB } from '../base/math'

/* What a blow leaves on him. */
export const MARKS = ['glass', 'sleeve', 'leg'] as const
export type Mark = (typeof MARKS)[number]
/* What strikes him, and where. */
export type Cause = 'leap' | 'fall' | 'wall' | 'bolt' | 'cable' | 'grip'
export const WHERE: Readonly<Record<Cause, Mark>> = { leap: 'sleeve', fall: 'leg', wall: 'glass', bolt: 'glass', cable: 'sleeve', grip: 'sleeve' }

/* One under `small` is gone after so many seconds by itself at the most, a larger one stays until it is mended. Blows closer together than `apart` seconds are one. While it is `fresh` it is what he needs, then a thing for when he likes. For `glad` seconds one sees that he was just made whole. */
export const MARK = { small: 0.5, fades: 80, apart: 1.6, fresh: 18, glad: 2 } as const
/* The moment of it, in seconds: he is thrown together, what broke flies, and what struck him is shown. As he is made whole a light goes up him in `rises`, and comes to each mark so far up. */
export const MOMENT = { flinch: 0.45, flies: 0.75, told: 2.6, rises: 0.8, up: { leg: 0.2, sleeve: 0.5, glass: 0.85 } } as const

/* How hard each strikes. */
export const HARD = { leap: 0.7, cable: 0.7, spark: 0.4, bolt: 0.9, tumble: 0.4, grip: 0.55 } as const
/* On the line: from this speed on, in cells a second, a wall or the ground leaves a mark, and `most` is as hard as it gets. */
export const DASH = { wall: 140, lands: 215, most: 285, least: 0.3, hard: 0.8 } as const

/* What each costs him: that share of his pace, how unevenly he steps, and how much faster his air goes. */
export const COSTS = { pace: 0.16, limps: 0.34, leaks: 0.6 } as const
/* So often a torn sleeve lets a little air go, in seconds, and how high it is on him. */
export const LEAKS = { every: 1.9, up: 10, out: 5, ink: [236, 244, 255] as RGB } as const

/* He goes down: so long he lies there before it grows dark, how long that takes, how long it is dark, and how long he still lies where he wakes. */
export const DOWN = { lies: 0.9, darkens: 0.9, dark: 0.35, wakes: 1.5 } as const
/* By a fire he lies so far from its middle; so near to it one who lives there tends to him, if that one is within `folk` cells of it, standing `beside` him where he woke, for so many seconds. */
export const FIRE = { side: 15, below: 7, near: 30, folk: 60, beside: 13, close: 3, hurries: 34, tends: 4.2, over: 20 } as const

/* What he can bear that does him good: living water and what grew. */
export const CURES: ReadonlySet<string> = new Set(['green', 'gourd'])
/* The light at his feet then: so much wider, and so much brighter. */
export const GLAD = { wide: 22, light: 0.5 } as const
/* The light when he is well again: how many, how far, how high over his soles. */
export const WELL = { n: 18, wide: 34, up: 11, ink: [255, 226, 150] as RGB } as const

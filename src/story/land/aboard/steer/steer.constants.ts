import { AGE } from './night'

/* Years a second at each pace. The simulation's own clock keeps them, so a sleep comes to the same world at any of them; the last goes as fast as the machine does. */
export const PACES = [10, 100, 1000, 3e6, Infinity] as const

/* Where he begins: beside a people, and where nobody lives. */
export const PACE = { homes: 1, wild: 4, refuses: 0.45 } as const

/* The fastest there is in each age of a people, or its next ones would be over before they are seen: camps last some millions of years, villages and kingdoms some thousands, an early modern age a thousand, and an industrial one a hundred or two. Elsewhere it goes as fast as it can. */
export const FASTEST: Partial<Record<number, number>> = { [AGE.camps]: 3, [AGE.village]: 2, [AGE.kingdom]: 2, [AGE.early]: 1, [AGE.industry]: 1 }

/* The years counted run after the newest word of the simulation, so many times a second; and seconds they stay when he is awake, and come and go. `late`: so long after he woke the last of them may still be told, for the simulation hears of it a little later. */
export const COUNT = { eager: 9, stays: 5, fades: 0.5, late: 0.5 } as const

/* Seconds the key is held until he lies down, and how fast its ring sinks again when it is let go. */
export const LIE = { s: 0.6, sinks: 3 } as const

/* Seconds he looks at what woke him, and how long nothing pressed counts, for a hand still steers the sleep. */
export const WOKEN = { looks: 5.5, slow: 0.9 } as const

/* So many cells about her and about what woke him are in the picture, with her sign so far over her in points of it; the years, her sill and the rims keep so many points free. */
export const GLANCE = { hull: 44, sign: 112, about: 62, edge: { side: 20, top: 40, foot: 62 } } as const

/* How many years an age of a people lasts as a rule: only how near the next one seems is read off it, never the year it comes. From `sure` on it nears it ever more slowly. */
export const LASTS: Partial<Record<number, number>> = { [AGE.camps]: 5e6, [AGE.village]: 3800, [AGE.kingdom]: 4000, [AGE.early]: 1300, [AGE.industry]: 230 }
export const AGES = { sure: 0.7, rungs: 8 } as const

/* So many years before the star goes out he is woken, each time once. */
export const ENDS = [3e8, 2e7] as const

/* In years: how near a ship counts as coming, how long a fall is news, how near its brink a world is the one he was woken for, how long after a village was fought over the war is still there, and how near one of `ENDS` counts as come. */
export const NEARS = { ship: 60, fall: 3000, hot: 2e6, war: 40, end: 2e6 } as const

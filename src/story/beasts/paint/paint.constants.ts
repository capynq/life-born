/* So far beyond the picture's rim nothing of one, nor of its shadow, is on it. */
export const SEEN = { edge: 26, below: 34 } as const

/* Its outline beside a villager's, and its shadow: how far a cell of height throws it, how flat it lies, how dark it is. */
export const DRAWN = { line: 0.7, x: 1.15, y: 0.7, flat: 0.52, much: 0.32 } as const

/* One is drawn anew in a frame, a second only if it has moved as much as `late`, and none that has moved less than `from`; each frame it was not counts as a small move. */
export const TURN = { from: 0.24, late: 0.7, ages: 0.004 } as const

/* So many are drawn anew in a frame at most, and from `near` points a cell on only one, those drawn for another zoom before all others: until its turn comes one is shown as it was drawn for the zoom before. */
export const TURNS = { most: 2, near: 6, one: 1, first: 1000 } as const

/* The room for a shadow, in cells to each side of the feet, behind and before them. */
export const CAST = { wide: 40, high: 17, low: 21 } as const

/* Cells left free round what is rounded off. */
export const BRIM = 2

/* How much each part of a pose counts as a move. */
export const STIRS = { yaw: 2.5, phase: 5, low: 3, look: 1.2, lies: 5, crouch: 5, fallen: 5, hackles: 4, wag: 0.12, breath: 0.04, chews: 0.1, blinks: 0.12 } as const

/* The light in a coat: how wide and how strong by day, how much more in the dark and when it runs, how it swells, and how low the sun is when it begins to show. */
export const GLOW = { r: 13, day: 0.1, dark: 0.42, flees: 0.5, pace: 1.7, dusk: 0.55 } as const

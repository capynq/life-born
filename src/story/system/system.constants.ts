/* Lengths are cells of the picture at zoom 1; an hour's flight in truth is a few seconds here. */
export const SUN = { r: 118, least: 0.7, most: 1.5, power: 0.5 }

/* A world of one Earth radius is this large; the others keep their order, squeezed. */
export const WORLD = { earth: 54, power: 0.22, least: 36, most: 96 }

/* A moon's radius by its share of its planet's, between `least` and `most` of it, and how much further out than the last one the next goes round; `reach` of its own radii about it are its own, so nothing that lies there is ever taken by it. `nearest`: the view sinks no closer than to a world so large. */
export const MOON = { size: 0.44, power: 0.4, least: 0.15, most: 0.27, reach: 2.4, ring: 0.3, gap: 9, stretch: 1.1, rate: 0.055, nearest: 34 }

/* The first orbit, the room between two worlds, and how the true ratio of their distances widens it. */
export const ORBIT = { first: 610, room: 95, wide: 250, most: 1.25, reach: 1.7, rate: 0.0042, rateAt: 1100 }

export const BELT = { wide: 120, room: 60, count: 560 }
export const FAR_BELT = { wide: 230, room: 160, count: 340 }

/* From the last orbit on: where the worlds end and where the emptiness is whole. */
export const EDGE = { from: 1.35, full: 3, least: 2600 }

/* What a world does to the ship: how hard it pulls, and how fast she is carried round it. */
export const FIELD = { pull: 760, swirl: 30, reach: 7, sunPush: 1500, sunPull: 420, passing: 330 }

/* How much there is to drink in what she flies over: a giant is hydrogen all through, a sub-neptune has only its deep envelope. */
export const GAS = { giant: 1, envelope: 0.7 } as const

/* A world's own turning, as a share of the pace the game's globes turn at. */
export const SPIN_SHARE = 0.22

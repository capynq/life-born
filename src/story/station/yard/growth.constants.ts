/* A yard is begun so many years after its people first left their world, and a ship takes it so many, a little more or less from people to people. */
export const YARD = { after: 8e6, ship: 2.6e8, varies: 0.2 } as const

/* A plate he welds on himself is worth so much of a ship: the folk do the next ones with him. */
export const WORTH = 0.05

/* The first ribs stand at once, the last ones when so much is done, and only from `plates` on she is clad. */
export const GROWS = { ribs: 5, ribbed: 0.42, plates: 0.08 } as const

/* The plates of a row, from her back down, and which of them a pilot can reach: the ones on her back, in these bays. */
export const ROWS = { per: 3.1, back: 3, from: 2, to: 18, last: 3 } as const

/* What stands within her, and when: three tanks, her machine and its bells. */
export const WITHIN = { tanks: [0.16, 0.26, 0.36], engine: 0.42, bells: 0.5, eye: 0.55 } as const

/* So many years have to go by until one looks anew how far she is. */
export const SLEEPS = 1e5

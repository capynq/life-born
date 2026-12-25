/* How warm a people is toward a stranger: what it is by nature, and what a gift adds; from there how near they come or let him come, and how many go to meet him. */
export const WARMTH = { mean: 0.45, lean: 0.55, gift: 0.34, calm: 0.012, most: 0.2, shy: 0.34, open: 0.55 } as const
export const NEAR = { shy: 104, warm: 19 } as const
export const GREET = { least: 0.4, most: 4.6, sees: 215, home: 330, fan: 0.62, deep: 9, moved: 15, lasts: [15, 34], again: [24, 60], late: [0.4, 3.6], glance: 170, gone: 6 } as const

/* They step back when he is nearer than this share of what they like, and hurry when he is nearer than that; children run home from him. */
export const YIELD = { from: 0.74, haste: 0.4, home: 1.4, to: 1.08, child: [9, 20] } as const

/* A thing set down for them: how far from their fire they see it, how soon one goes for it, how near he may stand to it and in how many seconds they dare all the same, seconds each part takes, how fast it is carried; and how far from his ship a thing must lie for them to take it as one. */
export const GIFT = { far: 300, soon: [1.2, 2.6], free: 0.62, stoop: 1.4, lay: 1.5, fetch: [1.2, 2.4], looks: [4, 9], lookers: 5, ring: 13, pace: 30, kept: 5, beside: 17, stays: [3, 6], before: 9, steps: 16, from: 0.9, dares: 14, turns: 16, clear: [0.35, 0.65, 1], ship: 90 } as const

/* Where a click finds one of them: half his width, how high his middle is and half his height. */
export const WHO = { half: 7, up: 7, high: 11 } as const

/* Where the things of others lie by the fire: so far from it, the first of them there and the next so much farther round. */
export const SHELF = { off: 21, from: 2.5, step: 0.5 } as const

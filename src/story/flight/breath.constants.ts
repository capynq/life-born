/* Below this much air he begins to want it; the want comes on over so many seconds and is gone in so few. */
export const WANT = { from: 0.14, comes: 75, goes: 0.55 } as const

/* Seconds from one breath to the next, at rest and out of breath: never three a second. `out` is the share of each in which he breathes out. */
export const RHYTHM = { rest: 3.8, short: 1.25, out: 0.45 } as const

/* How long the first deep breath of new air is felt, in seconds. */
export const RELIEF_S = 1.6

/* What the want of air takes of her push and her turning. */
export const WEAK = { push: 0.3, swing: 0.25 } as const

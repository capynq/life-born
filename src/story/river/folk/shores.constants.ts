/* Water that comes near a village: seconds between two looks, how far from its fire it is still theirs, the share of the grown who run to it, seconds until one sets out, and how far they stand from its bank. */
export const COMES = { looks: 0.35, near: 270, share: 0.75, late: 1.1, off: 5, spread: 60 } as const

/* What they do there: seconds they look, drink and are glad, and how fast one hops then. */
export const GLAD = { looks: [0.5, 1.6], drinks: [2, 4], lasts: [4, 9], hop: 2.6 } as const

/* Where it is no gift: how near its head they run from it, how far, and how far from the middle of its way a house stands in it. From so much of a lake on it takes along what lies loose, so many cells about it, that fast, every so many seconds. */
export const FLOODS = { near: 20, far: 62, wall: 2, from: 0.12, reach: 9, push: 30, every: 0.35 } as const

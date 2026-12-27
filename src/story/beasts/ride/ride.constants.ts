/* So near a beast he can get up, so long that takes, and so high he hops for it; one lower than `least` is too small. */
export const MOUNT = { reach: 22, s: 0.34, hops: 7, least: 6.5 } as const

/* Ridden, a beast goes faster than it runs by itself, and never slower than `least` cells a second; `turns`: so far round a thing in its way it goes, in radians. A leap: how fast it goes up, and at the least on. */
export const RIDES = { much: 1.35, least: 78, turns: 1.3, ahead: 14, leaps: 80, on: 52 } as const

/* Where he sits: from his hips to his boots, how far above its back, how much lower on the picture for each cell nearer, and how far before or behind it he is painted. */
export const SEAT = { hips: 5.1, above: 0.6, slant: 0.24, before: 0.4, turned: 0.3 } as const

/* Beside it, where he gets off: so many cells, and which ways from where it looks. */
export const OFF = { far: [12, 16, 9, 22], ways: [Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI, 0.9, -0.9, 0] } as const

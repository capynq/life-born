/* The lock: how long a door takes, how long the air, from how far off the outer door opens before him, how far he comes in until it shuts, how far back until it opens again, how far open a door lets one through, and after how many cells the other way he is going there, and in how long the marks are. */
export const TURNS = { doorS: 0.55, airS: 1.7, nears: 74, high: 46, in: -28, out: -45, lets: 0.6, round: 4, headsS: 0.3 } as const
/* No door shuts on him: so far about each. */
export const CLEAR = { outer: [-88, -48], inner: [-14, 14] } as const
/* Where the leaves of both doors run, in columns. */
export const LEAF = { outer: [-63, -57], inner: [-3, 3] } as const
/* From so much of the air on his weight comes back. */
export const WEIGHS = 0.55

/* What lets the air in: from the ceiling and from under the steps. */
export const JETS = [{ x: -44, y: -29, dx: 0.25, dy: 1 }, { x: -20, y: -29, dx: -0.2, dy: 1 }, { x: -6, y: 5, dx: -1, dy: -0.35 }] as const
/* And what goes out by the mouth. */
export const DRAIN = { x: -56, y: -21, dx: 1, dy: 0.12 } as const
export const JET = { grains: 26, far: 30, a: 0.6, lastsS: 0.55, spread: 0.5 } as const
/* The glass that shows how much air there is, and the lamp over the way out. */
export const GAUGE = { x: -13, y: -20, r: 5 } as const
export const SIGNAL = { x: -30, y: -27 } as const

/* What somebody left in the lock: it floats while there is no air, and falls when his own weight comes back. `floor`: how deep it lies then. */
export const LEFT = [
  { is: 'glove', x: -39, y: -9, floor: 2, turnS: 7 }, { is: 'wrench', x: -25, y: -16, floor: 7, turnS: 11 }, { is: 'cup', x: -13, y: -4, floor: 6, turnS: 9 },
] as const
export const FALL = { pull: 90, gives: 0.42, rises: 9, drifts: 3 } as const

/* The clamp: how long it takes to close about her tail, how far its arms swing, and how long it puffs. */
export const CLAMP = { closeS: 0.9, puffS: 1.4, x: 47, y: -18, open: 0.75, shut: -0.12, long: 24, hand: 14 } as const
/* From how far off to how near the sign over the mouth wakes. */
export const NEARS = { x: -76, from: 170, to: 50 } as const
/* The sign over the mouth, and the one that hangs over the inner door: where, how large, and how long what bears it. */
export const WAY_IN = { x: -86, y: -66, w: 31, h: 17, post: 10, out: false } as const
export const WAY_OUT = { x: 6, y: -38, w: 31, h: 17, post: 6, out: true } as const
/* From how far behind the inner door to how near its sign wakes. */
export const LEADS = { from: 110, to: 30 } as const
/* What tells that a door of the lock is at work: the seam of light that grows along it as the air comes or goes, how far it shines, and the marks that run toward it. */
export const WORKS = { outer: { x: -55, y0: -30, y1: -11 }, inner: { x: -6, y0: -13, y1: 9 }, r: 26, marks: 3, apart: 5, runs: 7 } as const
/* Where he stands in the lock while it lets him out. */
export const WAITS = { x: -50, y: -11 } as const

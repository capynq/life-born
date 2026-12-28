/* The pilot's body on the station, in cells: half as wide as he is, from his soles to his crown, and how far from the mast he reaches while he hangs on it. */
export const BODY = { half: 3, high: 17, middle: 8, mast: 16 } as const

/* Boots that hold on: how fast he walks and how softly he gets there, how high a step he takes, how deep a drop he goes over by himself, and how much of his pace is left over the rim of a shaft. */
export const WALK = { pace: 44, ease: 5, step: 6, drop: 70, over: 0.12, least: 2, stride: 26 } as const

/* The hull draws him, a little: whole up to `near` over it, nothing from `far` on. Whoever leaves it faster than that can hold does not come back. */
export const DRAW = { pull: 26, near: 34, far: 112, under: 44 } as const

/* A leap: the softest and the hardest, for how long a held key makes a leap grow after he has left the ground and how late in that most of it comes, how far from straight up a key sends him, how hard a leap is that is only tapped, and how steep one is that is pulled along the ground. A key counts that was pressed so many seconds before he could. */
export const LEAP = { least: 27, most: 88, holdS: 0.45, late: 1.7, lean: 0.72, tap: 0.25, up: 0.16, early: 0.22 } as const

/* Small jets of the suit: they bend an arc and no more. */
export const PUFF = { push: 15, most: 34 } as const

/* His hands: an edge so far over his soles is still in reach, and so fast he draws himself up on it. A wall slows him down by so much a second. */
export const HANDS = { low: 1, high: 21, climb: 26, slows: 2.6, off: 26, mast: 5, foot: 8, grip: 14 } as const

/* The rungs near the rim of a shaft: from so deep under it on they slow him, how softly, to what pace, how fast they lead him aside, and how far over his soles the rim is that his hands take. Standing no farther off than `step`, he steps in with the key for down. */
export const RUNGS = { from: 96, slows: 2.6, up: 21, aside: 15, reach: 18, step: 26 } as const

/* How his body turns in the air: softly, at most so far from upright, and from so far over the ground on he brings his feet down. From this speed on he turns once over himself; stepping down he hardly leans. */
export const TURN = { eager: 4.2, most: 1.25, feet: 26, over: 47, lost: 0.55, fall: 0.3, rights: 0.55, roped: 7 } as const

/* Out of reach of everything: so far beyond the hull he can only drift. No wall is thicker than `wall`. */
export const LOST = { side: 26, below: 30, afterS: 0.5, wall: 80 } as const

/* On his line, or thrown by it, he goes faster than any leap: from `slide` on he slides over an edge instead of stopping there, from `slips` on his hands do not hold a mast. On the line he comes to stand when he is slower than `stand` and `along`; else he skims off the hull, and off a wall, with so much of his speed. */
export const SWUNG = { slide: 100, slips: 140, stand: 48, along: 80, skims: 0.4, rubs: 0.94, wall: 0.5 } as const

/* A gap: so near him it begins, and up to so far it is one to be leapt over, looked for in such steps. */
export const GAP = { brink: 9, most: 84, step: 4 } as const

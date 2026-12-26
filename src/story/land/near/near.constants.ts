/* How near the view may come: `far` is the whole picture as it was, `foot` has him more than a quarter of the picture high, `ship` holds her and the mark over her. Whole numbers: where the view rests, a point of the sheet is a point of the picture. */
export const NEAREST = { far: 1, foot: 7, ship: 3 } as const

/* How near it is when a story is opened; a notch of the wheel and how far an end gives way, both in powers of e; how eagerly it follows, how fast at most, how soon an end takes it back, and what is as good as there. After so many seconds without the wheel it goes on to the next whole step, unless it was moved by less than `slack` of itself. What will be seen from there is begun `ahead` seconds before. */
export const NEAR = { first: 2, notch: 0.17, over: 0.12, eager: 9, fastest: 2.6, back: 9, still: 0.0015, rests: 0.16, slack: 0.1, ahead: 0.2 } as const

/* From this nearness on a cell has more than one point; from there on as many as it is large. */
export const FINE_FROM = 1.5

/* So many milliseconds a frame go into drawings that will only be seen in a moment. */
export const AHEAD = 1.5

/* The sheet is so many cells larger than what is seen of it. */
export const MARGIN = 5

/* From near the view keeps to him: by `at` it no longer leans to his ship, has him `above` cells over the middle, goes `pace` times as fast, and never lets him further out than `hold` of the picture; while it leans to something else as far as `loose` of the half, and `tightens` is how soon that is over. A jolt is `jolts` of what it is from afar, in cells: so it stays within the sheet's margin. */
export const KEEPS = { from: 1, at: 2.6, above: 6, pace: 3, hold: 0.3, loose: 0.9, tightens: 1.6, jolts: 0.3 } as const

/* While the view is at something else he cannot bring it so near that she is further from its middle than this share of it; and on the way back to her first it goes to her, and as it does it comes nearer. */
export const GLANCES = { x: 0.42, y: 0.42 } as const
export const BACK = { x: 0.28, y: 0.38 } as const

/* Where the view begins to lie between two cells of the ground. */
export const BETWEEN = { from: 1, to: 1.15 } as const

/* The view leaves its whole point only for more than this, so that he does not tremble as it goes with him. */
export const CLINGS = 0.8

/* Her body from near: so many points of it are drawn a frame at least when she is seen so, and ahead of that; its dark line is so many cells wide, and from `split` points a cell on her layers are half as high. */
export const HULL = { points: 3500, ahead: 700, rim: 0.4, split: 4 } as const

/* The picture's size in cells until it is known. */
export const UNFITTED = { w: 720, h: 450 } as const

/* A sheet of the ground is larger by this share, so that it still does while a coarser one is made. */
export const LAGS = 0.1

/* At rest and on the way back a sheet with so many points fewer is held ready: made only when it is wanted it would come too late. */
export const COARSER = 2

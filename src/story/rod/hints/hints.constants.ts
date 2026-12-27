/* A dead lamp is told of from within `near`, where the spark reaches it, and only where no iron stands within `clear` of him, which would strike him. */
export const TELLS = { clear: 20, near: 58 } as const
/* The stage of the film: where he and the two lamps stand, his arm, the glass of a lamp over its foot, and how fast the crack breaks anew. */
export const PLAYS = { him: { x: 8, y: 36 }, lamps: [{ x: 41, y: 33, high: 21, seed: 3 }, { x: 56, y: 37, high: 21, seed: 5 }], hand: { x: 5, up: 8.5, back: 7 }, glass: { x: -5, up: 17 }, beats: 24 } as const

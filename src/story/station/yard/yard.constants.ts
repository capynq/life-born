/* The crane on the upper way: how far before it its hook hangs, how quickly it drives and lets the hook down, how high over her back a plate hangs, and from when on it follows those at work. */
export const CRANE = { reach: 168, pace: 26, slack: 30, up: -382, reels: 74, over: 46, cord: 34, waits: 1.1 } as const

/* A loose plate: half as wide and half as high as it is, how far off he takes hold of it, on which cord it follows him, and in how many seconds it goes to its seat. */
export const PLATE = { wide: 23, high: 23, reach: 62, cord: 30, sets: 0.8, seat: 84 } as const

/* The stack on the bridge: where one stands before it. */
export const PILE = { x: 470, y: -239, wide: 23, high: 11 } as const

/* So many open seats show themselves, the nearest first. */
export const SEATS = { most: 8, shown: 3, near: 260 } as const

/* The gap round a plate: how near the flame closes it, how quickly a bead cools, and how long it is seen. */
export const RIM = { melt: 3.2, cools: 0.45, least: 0.01, snap: 16, press: 13 } as const

/* His torch out there: how quickly the flame goes by hand, in how many seconds it runs along a whole gap by itself, how far a hand moves that leads it and for how long it then does, how near he has to be, how far from it he floats, and how he gets there and back. */
export const TORCH = { hand: 110, takes: 1.6, stirs: 0.8, led: 0.3, reach: 100, side: 15, over: 3, eager: 5, idles: 0.5, back: 0.55, sparks: 46 } as const

/* The folk: how fast they walk, how long they stand still, from where on they look at him, how far off they hop with him, how high and for how long. */
export const FOLK = { pace: 19, rests: 4.5, looks: 74, cheers: 300, hop: 9, hopS: 1.5 } as const

/* The great moment, in seconds: she waits, backs out of the slip, and goes until she is a point. */
export const LEAVES = { waits: 3.2, backs: 8, goes: 9, out: 1110, turnsS: 1.2 } as const

/* From where one sees it: the middle of the picture, how small all of it is, and how soon one is there. */
export const WIDE = { x: 640, y: -170, z: 1 / 3, eager: 0.7, after: 0.8 } as const

/* The flame, as what the tool's key does at a rim. */
export const FLAME = { chosen: 'torch' } as const

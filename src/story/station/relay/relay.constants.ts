import type { RGB } from '../../base/math'

/* How near its place he sets the tip on, and how near he is offered to. */
export const SETS = { reach: 30, near: 90, point: 16 } as const

/* The tip and the place it belongs to glint together, once in so many seconds: from this one sees that they are one thing. */
export const GLINT = { c: [255, 184, 92] as RGB, lastsS: 3.2, r: 13, least: 0.18, most: 0.6 } as const

/* How long it takes to come alive, and how long until the last star stands in the glass. */
export const WAKES = { overS: 3, starsS: 9 } as const

/* The call: a soft round that goes out from the tip once in so many seconds, how far and how clear it is at first; for calm eyes a few that stand still. */
export const RINGS = { c: [150, 205, 235] as RGB, everyS: 4.6, lastsS: 9, r: 240, a: 0.34, still: [0.12, 0.26, 0.42], least: 3 } as const

/* The lamp of the room, once it burns again. */
export const ROOM_LAMP = { r: 62, z: 12, a: 1.15, c: [255, 196, 124] as RGB } as const

/* The lights along the rod, once it calls. */
export const ROW = [0.12, 0.31, 0.5, 0.69, 0.88] as const

/* The glass: its rim, what is in it before, and how many stars it takes. A star with a people is warm. */
export const GLASS = { rim: [143, 216, 224] as RGB, ground: [10, 22, 34] as RGB, glow: 30, stars: 34, home: [223, 252, 255] as RGB, lived: [255, 190, 110] as RGB } as const

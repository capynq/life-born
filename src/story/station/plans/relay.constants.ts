/* The small one that called home, in its own cells: 0 is where its beam meets the ball. */
export const BOX = { left: -240, top: -230, w: 540, h: 460 } as const
export const DOCK = { x: -106, y: -40, len: 84, out: -68, sole: -2 } as const
/* Its one room is a ball, with a floor laid in it. */
export const BALL = { x: 46, y: 0, r: 42 } as const
export const ROOMS = [{ x0: 8, y0: -38, x1: 84, y1: 26, round: { x: BALL.x, y: BALL.y, r: 38 } }] as const
export const DOORS = [{ x0: -12, x1: 18, y0: -24, y1: 2 }] as const
export const MAST = { x0: 60, y0: -40, x1: 72, y1: -150 } as const
/* The rod that called: where it begins, where it ends, and what stands across it, each so far out and so tall. */
export const ROD = { x0: 100, y0: 0, x1: 216, y1: -10, wide: 3, across: [[126, 17], [150, 13], [172, 10], [194, 6]] } as const
/* The end of the rod, the glass in the room, and the lamp over that. */
export const CALLS = { rod: ROD, socket: { x: 221, y: -11 }, foot: { x: 210, y: -12 }, glass: { x: 46, y: -11, r: 11 }, lamp: { x: 46, y: -31 } } as const
/* The tip of the rod broke off, and the sail caught it; the can lies just inside its door. */
export const LOADS = { tip: { x: 77, y: -154 }, fuel: { x: 13, y: -5 } } as const
export const ADRIFT = [{ is: 'mug', x: 32, y: 12, r: 5 }, { is: 'page', x: 62, y: 14, r: 5 }, { is: 'jar', x: 27, y: -14, r: 5 }] as const
export const VIEW = { eyes: { x: 10, y: -11 }, near: { x: 46, y: -4 }, lamp: { x: -14, y: -34 }, small: null, wayOut: { x: -26, y: 2 }, aimed: { x: 220, y: 130 } } as const

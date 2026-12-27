/* The dark post by the first star, in its own cells: 0 is on the axis where the node meets the drum. */
export const BOX = { left: -330, top: -215, w: 730, h: 400 } as const
export const DOCK = { x: -262, y: -55, len: 84, out: -224, sole: -17 } as const

export const ROOMS = [{ x0: -56, y0: -30, x1: -4, y1: 30 }, { x0: 4, y0: -54, x1: 116, y1: 54 }, { x0: 122, y0: -54, x1: 236, y1: 54 }] as const
/* What one goes through from outside and from room to room. */
export const DOORS = [{ x0: -78, x1: -56, y0: -37, y1: -11 }, { x0: -4, x1: 4, y0: -13, y1: 15 }, { x0: 116, x1: 122, y0: -16, y1: 14 }] as const
/* Its mouth and the node behind that stand open to the dark: there it is as outside. */
export const OPEN = { x0: -78, y0: -41, x1: -4, y1: 34 } as const
/* The far drum has gone dark, and on its wall is a lamp. */
export const GLOOM = { room: { x0: 122, y0: -54, x1: 236, y1: 54 }, lamp: { x: 212, y: -44 } } as const
/* The great window. */
export const EYE = { x: 184, y: -8, r: 29 } as const

/* The mast of the wing. */
export const MAST = { x0: 172, y0: -58, x1: 189, y1: -194 } as const

export const LOADS = { chart: { x: 201, y: 30 }, fuel: { x: -22, y: 2 }, iron: { x: 104, y: 16 } } as const

/* What floats in the rooms, where it is at first and how large it is to a hand. */
export const ADRIFT = [
  { is: 'pot', x: 146, y: -20, r: 8 }, { is: 'mug', x: 72, y: 24, r: 5 }, { is: 'water', x: 92, y: -8, r: 5 }, { is: 'jar', x: 60, y: -14, r: 5 },
  { is: 'tube', x: 222, y: -34, r: 7 }, { is: 'tube', x: 166, y: 36, r: 7 }, { is: 'page', x: 131, y: 2, r: 5 }, { is: 'page', x: 224, y: 14, r: 5 },
  { is: 'jar', x: -44, y: 18, r: 5 }, { is: 'clock', x: 13, y: 32, r: 9 },
] as const

/* Where the view stands from outside and within, where the lamp hangs, the small one waits, and one comes out again. */
export const VIEW = { eyes: { x: 30, y: 0 }, near: { x: 92, y: 4 }, lamp: { x: -80, y: -47 }, small: { x: -100, y: -58 }, wayOut: { x: -90, y: -12 }, aimed: { x: 300, y: 90 } } as const

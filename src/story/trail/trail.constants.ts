/* The threads of light behind her live this long, in seconds; one knot is laid each `every`. */
export const THREAD = { life: 2.6, most: 192, every: 1 / 60 }

/* Loose things in space: embers, breath, stones' dust. */
export const BIT = { ember: 0, puff: 1, grit: 2 } as const

export const MOST_BITS = 640

/* Where each number of a knot stands. */
export const KNOT = { x: 0, y: 1, vx: 2, vy: 3, a: 4, age: 5, nx: 6, ny: 7, wide: 8, cells: 9 } as const

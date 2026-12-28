import { hex } from '../../../base/math'

/* The first rungs down the shaft, on its right wall as they are built in: how many are lit, how far apart, and how much. `torn`: so deep the wall before them is gone. */
export const RUNG = { c: hex('#bfe6f5'), many: 6, first: 6, apart: 6, from: 9, to: 3, a: 0.75, rails: 0.55, torn: 42 } as const
/* What rises out of it, in cells and seconds. */
export const BREATH = { c: hex('#cfe9f6'), many: 34, salt: 2210, rises: 7, high: 86, under: 34, off: 5, spreads: 0.7, sways: 6, slow: 0.35, a: 0.75 } as const

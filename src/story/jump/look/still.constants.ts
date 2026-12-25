import type { RGB } from '../../base/math'

const INK: RGB = [176, 208, 255]

/* How wide the light in her is, in cells, and in how many seconds it goes out while she leaps. */
export const STILL_LIGHT = { wide: 15, fadesS: 0.8, ink: INK } as const

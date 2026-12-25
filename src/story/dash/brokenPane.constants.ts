import type { RGB } from '../base/math'

/* Where the stone hit her window, as shares of the picture. */
export const ORIGIN = { x: 0.93, y: 0.13 }

/* The splits out of that place: which way in radians, how long in heights of the picture, and where along it another one leaves it, how far aside and how long. They are uneven, as glass breaks; no split joins another across. */
export const SPLITS = [
  { a: 0.5, long: 0.09, at: 0, aside: 0, more: 0 },
  { a: 1.24, long: 0.2, at: 0.45, aside: 0.7, more: 0.09 },
  { a: 1.92, long: 0.58, at: 0.24, aside: -0.4, more: 0.2 },
  { a: 2.72, long: 0.11, at: 0, aside: 0, more: 0 },
  { a: 3.0, long: 0.7, at: 0.3, aside: -0.34, more: 0.3 },
  { a: 4.3, long: 0.08, at: 0, aside: 0, more: 0 },
] as const

/* A split runs straight for so many cells, then goes another way by up to so many radians, by half as much `calms` cells out. */
export const KINK = { every: 23, by: 0.2, calms: 80 }

/* The shards between them bend what lies behind: by so many cells at most, how much darker one is, and how much of her lamps another one throws back. */
export const SHARD = { bend: 6, dark: 0.3, shine: [17, 23, 32] as RGB, reach: 0.42 }

/* The crushed glass right where it hit: its radius in heights of the picture, and the size of a crumb in cells. */
export const CRUSHED = { r: 0.02, crumb: 3 }

/* An edge of glass: the light it catches, and the dark beside it. Only parts of a split catch any, in lengths of so many cells. */
export const EDGE = { light: [206, 230, 246] as RGB, dark: [4, 8, 20] as RGB, most: 0.62, least: 0.13, run: 11 }

/* It shows from so little damage on, and is laid out anew in so many steps. */
export const BROKEN = { from: 0.08, steps: 24 }

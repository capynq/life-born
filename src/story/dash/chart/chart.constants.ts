import type { RGB } from '../../base/math'

/* The button of the star map: a small chart in its own piece of her sill. Its middle stands so far right of the picture's middle and so far over its lower edge, half as wide and high as this; it answers a pointer a little beside it too. */
export const CHART = { x: 104, up: 15, half: 12, high: 11, more: 2, eager: 11, rises: 7, over: 40 } as const

export const CHART_WORD = { opens: 'stars', shuts: 'back' } as const
export const CHART_KEY = 'm'

/* The stars on it from its middle, and which of them a line joins: the way she could go. */
export const STARS = [[-6, 3], [-2, -4], [3, 1], [7, -5], [6, 5], [-7, -5]] as const
export const WAYS = [[0, 1], [1, 2], [2, 3]] as const

export const CHART_INK = { line: [96, 128, 190] as RGB, star: [214, 226, 255] as RGB, lit: [255, 216, 130] as RGB } as const

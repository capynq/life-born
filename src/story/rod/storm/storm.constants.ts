import type { RGB } from '../../base/math'

/* The rod where it stands: its number on a ground, how far from where she sets down and in how many draws a place is sought; it reaches `over` cells up, and `under` it is what stands about it. */
export const SITE = { id: 904, from: 200, more: 100, draws: 120, over: 32, under: 8, water: 46, home: 70, some: 0.3 } as const
/* Dead lamps lead from it toward where she sets down: so many, so far apart, the first so far off, how high they are, and how far from her they end. */
export const POSTS = { n: 5, step: 40, first: 34, high: 25, strays: 7, ship: 64 } as const
/* How long a lamp burns: woken by lightning, and by him. */
export const WAKES = { world: 7, hand: 75, dims: 3 } as const
export const GLINTS = { s: 3 } as const

/* Its cloud: half its width and depth, how high it hangs over the ground's picture, how far and how fast it wanders. `stays`: so far beyond the end of a ground it is still seen from there; `gathers`: so many seconds it takes to draw together over one she flies on to. */
export const CLOUD = { rx: 150, ry: 95, up: 86, wander: 46, pace: 0.045, thick: 0.62, stays: 200, gathers: 9 } as const
/* Lightning: seconds between two, how long it is known before, how far one hears it, and how strong it is. */
export const STRIKES = { least: 4.5, more: 5, tells: 1.0, much: 0.92, him: 0.3 } as const
export const RAIN = { n: 150, long: 7, pace: 330 } as const

/* A tree that is struck and a trunk: how wide and high the flames are, how long they burn, and how long the tree is black. */
export const TREE = { wide: 3, half: 4, high: 1.25, s: 6, black: 60, fades: 20 } as const
export const TRUNK = { high: 12, s: 16 } as const
/* What sets wood alight, how many trees are dry, and what a burning trunk gives to what is near. */
export const KINDLES = { least: 0.5, dry: 0.6, beat: 0.6, reach: 24, heat: 0.22 } as const

export const SKY = { deep: [16, 16, 30], mid: [34, 36, 58], pale: [66, 70, 100], rain: [128, 146, 190], dust: [150, 130, 116] } as const satisfies Record<string, RGB>
export const LAMP = { iron: [70, 74, 92], shade: [34, 34, 50], rust: [126, 76, 56], dead: [58, 66, 84], glow: [255, 220, 150], hot: [255, 247, 222] } as const satisfies Record<string, RGB>
export const CAIRN = { pale: [150, 144, 150], mid: [104, 98, 112], deep: [60, 56, 74] } as const satisfies Record<string, RGB>

import type { RGB } from '../../base/math'

/* The mound over their den: half its width and its height, how rough its rim is, and its mouth. */
export const MOUND = { rx: 15, ry: 10, rough: 1.5, mx: 6, my: 5.6, shade: 0.34 } as const
export const ROCK: Readonly<Record<'dark' | 'mid' | 'light' | 'mouth' | 'moss', RGB>> = { dark: [58, 54, 62], mid: [92, 86, 92], light: [136, 128, 128], mouth: [14, 12, 20], moss: [78, 96, 70] }

/* The way that leads out of it: so many old prints, and how strong a print is. */
export const TRAIL = { n: 22, step: 5.6, much: 0.42, side: 1.3, bends: 0.09, ink: [44, 30, 32] as RGB } as const

/* The light their eyes give back: how far one is from the other, how wide its shine is, and how much of it there is in the dark, near him, and before a leap, when they grow; and how long they stay shut. One `turned` away shows none, but a glint while it creeps up on him or is about to leap. */
export const SHINE = { apart: 1.35, r: 5, dark: 0.55, near: 0.45, far: 130, winds: 0.5, grows: 0.5, blinks: 4.6, shut: 0.32, least: 0.03, turned: -0.45, glints: 0.42, creeps: 0.2 } as const

/* What is painted so few rows before one is its own grass. */
export const SIGHT = { own: 0.65 } as const

/* The blades about one that goes low: how far apart they stand, how far about it, how high they rise, and how they sway: lighter than the ground, for dark ones would be read as its legs. */
export const BLADES = { x: 3, y: 2, wide: 20, deep: 5, high: 5, sways: 7, lighter: 1.12 } as const

/* The brand in the hand of one who watches, from his feet up. */
export const BRAND = { from: 8, to: 14, side: 4, half: 2.2, high: 7, wood: [92, 62, 44] as RGB, pool: 34 } as const

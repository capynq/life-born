import type { RGB } from '../base/math'

/* A burning rock as it comes: seconds; at the most and at the least how high it first shines; how far aside for each cell of height; how much of its way it makes evenly, and how suddenly the rest; half its width first and last; and how far behind its light stands in the land. */
export const COMES = { s: 10, high: 335, least: 150, slant: 0.66, even: 0.3, sudden: 5.2, small: 5, large: 16, grows: 2.2, behind: 150, top: 24 } as const

/* Pushed at the right moment, `from` to `to` seconds before it is down: how fast it goes up again, what pulls it down, how far it flies, and how much farther to come down clear of houses. */
export const FLUNG = { from: 1.55, to: 0.1, up: 185, pull: 135, far: 215, clear: 130 } as const

/* Pushed earlier or later it is only turned: so far aside, how soon it has turned, and how long it is held up at such a share of its pace. */
export const TURNED = { far: 54, eager: 5, holds: 0.9, pace: 0.3 } as const

/* How far a press may be from it, and from its way down to the ground; how near the place he must be, where he goes to if he is farther, and how clear of a wall it comes down. */
export const HITS = { round: 26, near: 72, stand: 40, clear: 16 } as const

/* Time as a push strikes it: so many seconds at such a share of its pace; the rock as a wave is on its way to it; and how much sooner than the wave the picture has to tell where it would go. */
export const BLINK = { s: 0.2, pace: 0.1, waits: 0.3, ahead: 0.35 } as const

/* The jolt of the picture as it is struck and as it comes down, how it trembles before, and how soon that is over. */
export const JOLT = { hit: 0.6, down: 1, before: 0.16, calms: 0.9 } as const

/* The world's push where it comes down, and the heat it brings to a house beside it. */
export const DOWN = { reach: 34, push: 95, heat: 22, burns: 0.6 } as const

/* When one comes: on foot by a village, seconds after stepping out, with the glove on; `one` of so many visits. */
export const WHEN = { from: 30, more: 60, one: 3, near: 240 } as const

/* It comes down on the house whose way from him is nearest to this. */
export const RUN = 165

/* The scar: its half width, how long the stone in it glows, and where the numbers of such stones begin: past those of the iron by the villages (`STREWN_ID` and four for each cell of the map). */
export const SCAR = { r: 18, hot: 240, embers: 45, id: 50_000 } as const

/* Its smoke: one ball every so many cells of its way, so many at the most, for so many seconds; its size against the rock's, how much it grows and at the most; how far it reaches back at first; and how much of what thins it are lumps, the rest being fine grain. */
export const TRAIL = { gap: 6, most: 96, s: 6.5, size: 0.62, grows: 2.1, wide: 15, back: 190, lumps: 0.62 } as const

/* Where it strikes: a ball of fire so wide that is smoke soon after, how many balls, and how fast they fly apart. */
export const BURST = { r: 12, balls: 15, v: 62, up: 46, flash: 0.12 } as const

/* The spot where it will come down: half its width first and last, and how dark. */
export const SPOT = { wide: 58, least: 19, dark: 0.68 } as const

/* Its light over the land: in so many steps, how strong first and at last, how soon it is there and gone; how long a shadow may be for each cell of height, and how far about the place shadows turn. */
export const DAWN = { steps: 14, first: 0.56, last: 0.94, comes: 1, goes: 1.1, long: 4.2, round: 290, trees: 60, dark: 0.5 } as const

/* A blast bends trees: how fast it goes, how far, by how many cells, and how it dies away. */
export const GUST = { pace: 330, reach: 230, bends: 7, fades: 2.1, sways: 8.5, s: 2.2 } as const

export const FIRE_INK: readonly RGB[] = [[255, 250, 226], [255, 214, 120], [255, 142, 58], [208, 66, 40], [96, 40, 48]]
export const ROCK_INK: readonly RGB[] = [[255, 224, 150], [214, 104, 58], [122, 62, 58], [66, 44, 56]]
export const SMOKE_INK: readonly RGB[] = [[255, 176, 88], [206, 84, 52], [120, 66, 66], [78, 60, 74], [122, 106, 118]]
export const OMEN: RGB = [255, 150, 74]
export const STEAM: RGB = [236, 244, 250]
export const CHAR: readonly RGB[] = [[34, 24, 32], [62, 42, 46], [98, 64, 56]]

/* He is always so far within the picture as it leans to the rock, and it stays there so long after; so much of the last of its way is seen from near too. */
export const LEAN = { edge: 74, stays: 1.4, last: 95 } as const

/* A door that is shut on him: its boards, the seam in their middle, and bars across at these heights. */
export const BOARDS = { wood: [150, 104, 70], seam: [112, 74, 54], bar: [196, 146, 98], bars: [1, 5] } as const satisfies Record<string, RGB | readonly number[]>

/* As a push strikes it: seconds in all, and in which a bright core is seen; how wide that is against the rock; how far the ring opens, how thick it is first and how strong. */
export const FLASH = { s: 0.42, core: 0.05, small: 0.62, opens: 74, thick: 7, a: 0.85, rays: 9 } as const

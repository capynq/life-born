import type { RGB } from '../../base/math'
import type { Round } from '../../rounds/rounds.constants'

/* So long before the stroke its key comes, so long it is down, and so soon after it is gone, in shares of the film. */
export const STRIKE = { before: 0.2, down: 0.12, after: 0.24 } as const
/* She and he as it grows dark: where she stands, her door, the ground under both; the dark and the most there is of it; and the light in her. */
export const DUSK = { her: 28, door: 27, row: 30, ink: [8, 10, 34] as RGB, most: 0.72, lamp: [255, 196, 110] as RGB, stars: [[20, 4], [31, 8], [39, 3]] } as const
/* He at a fire: from where to where he limps, the fire, the one who lives there, their ground, and how he is hurt. */
export const TENDED = { from: 4, him: 14, fire: 25, one: 36, row: 33, before: { glass: 0.9, sleeve: 0.9, leg: 0.9 } } as const
/* The round of the ground she leaves: the height of its top, and how round it is. */
export const LIMB = { y: 28, r: 42 } as const
export const UP = { high: 15, head: 6, stem: 1 } as const
/* The hole in her side. */
export const WOUNDED = { x: 16, y: 21, w: 9, h: 7 } as const
export const HAMMER = { w: 4, h: 6, long: 17 } as const
/* Her back that is not done yet reaches so far. */
export const RIBS = { till: 25, c: [214, 150, 96] as RGB } as const
export const AFAR = { sun: [120, 210, 255] as RGB, ground: [[74, 40, 84], [112, 58, 112], [216, 130, 170]] as readonly RGB[] } as const
export const SEEN: readonly { x: number; y: number; is: Round }[] = [{ x: 8, y: 12, is: 'water' }, { x: 22, y: 8, is: 'leaf' }, { x: 36, y: 12, is: 'house' }]
/* Where it grows in the water he wades through; the world it goes over, and from where; the ways of the stars over her while the years run; and the first houses. */
export const SPROUTS = [[19, 26], [26, 21], [33, 27], [38, 22]] as const
export const GREENED = { x: 22, y: 18, r: 15, from: { x: -6, y: 4 }, c: [96, 132, 190] as RGB } as const
export const YEARS = { pole: { x: 26, y: 6 }, rounds: [11, 18, 26], long: 0.9, ink: [206, 226, 255] as RGB } as const
export const HOUSES = [[9, 21], [35, 19], [23, 15]] as const
/* Her round window, and the green behind it. */
export const PANE = { x: 28, y: 17, r: 13 } as const
export const GROWN: RGB = [130, 230, 130]
/* The maker and he, and the way of the hammer from one hand to the other. */
export const GIVEN = { him: 12, maker: 32, y: 17, from: 26, to: 19 } as const
/* She on her legs: her middle, how long she is, how far from it the legs begin and end, and the height of the ground. */
export const STANDS = { x: 22, y: 16, len: 23, hips: 3, feet: 12, foot: 30, ink: [206, 214, 232] as RGB, dark: [92, 102, 128] as RGB, dust: [168, 150, 150] as RGB } as const

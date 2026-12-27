import type { RGB } from '../../../base/math'

/* What there is for his hands in the rooms: a lamp's switch, the can over the bed, what is ripe, one who would like it, the wheel of the great window, the ball that floats, a pipe that leaks. */
export type Deed = 'lamp' | 'water' | 'pick' | 'give' | 'greet' | 'wheel' | 'ball' | 'leak'
export const DEEDS: ReadonlySet<string> = new Set<Deed>(['lamp', 'water', 'pick', 'give', 'greet', 'wheel', 'ball', 'leak'])

/* From how far his hand does it, and how near the pointer has to be; `catches`: to the ball, which does not hold still. What he faces counts as so much nearer (`faces`), also when it is less than `before` behind him. */
export const REACH = { hand: 19, ball: 30, greet: 17, point: 13, catches: 22, faces: 5, before: 2 } as const

export const SWITCHES = [{ room: 'living', x: 58, y: 18 }, { room: 'bridge', x: 247, y: 18 }] as const
/* The garden: how many times it is watered until it is ripe, how long one pours, how soon it grows then, and where its stems stand. */
export const GARDEN = { x: 164, y: 34, hand: 24, steps: 4, first: 1, pourS: 1.6, growS: 1.3, can: { x: 158, y: 8 }, stems: [154, 159, 164, 169, 174] } as const
/* The great window: how long it takes from one world to the next, and how far they are apart. */
export const VISTA = { turnS: 1.7, apart: 78, spins: 7 } as const
/* The ball: its size, the well it is in, how hard it is thrown, how much of it is left after a wall, after a second, and after one for calm eyes. */
export const BALL = { r: 4, x0: 185, x1: 231, y0: -92, y1: 40, throws: 74, gives: 0.82, slows: 0.86, rests: 0.3, starts: { x: 208, y: 4 }, catches: 17, holdsS: 0.7 } as const
/* The pipe: where it leaks, how long it takes to close, and how far the steam goes. */
export const LEAK = { x: 269, y: 24, closeS: 2.4, far: 34, grains: 34 } as const
/* The string of lanterns over the living room: one more for each thing he gives. */
export const LANTERNS = { from: { x: 66, y: -44 }, to: { x: 172, y: -44 }, sags: 13, most: 11, first: 2, comesS: 0.9 } as const

export const PETALS: readonly RGB[] = [[255, 176, 206], [255, 222, 128], [214, 176, 255]]
export const LEAVES: readonly RGB[] = [[52, 112, 74], [92, 164, 84], [154, 212, 108]]
export const WET: RGB = [150, 214, 255]
export const GLOWS: readonly RGB[] = [[255, 170, 92], [255, 212, 124], [255, 130, 110], [178, 220, 255]]
export const FLAME: RGB = [150, 214, 255]

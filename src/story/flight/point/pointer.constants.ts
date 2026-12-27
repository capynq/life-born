import type { RGB } from '../../base/math'

/* What the pointer is where it lies now: a cross that only points, a hand that would take or set there, one that holds, and a flame where it would weld. */
export type PointerKind = 'cross' | 'open' | 'closed' | 'flame'

/* Drawn about its middle. */
export const POINTERS: Record<Exclude<PointerKind, 'cross'>, readonly string[]> = {
  open: ['...#.#...', '.#.#.#.#.', '.#.#.#.#.', '.#.#.#.#.', '.#######.', '########.', '########.', '.######..', '..#####..'],
  closed: ['.........', '.........', '..#.#.#..', '.#######.', '.########', '########.', '########.', '.######..', '..#####..'],
  flame: ['....#....', '....##...', '...###...', '..####...', '..#####..', '..##.##..', '..#...#..', '...###...'],
}

export const POINTER_INK: Record<PointerKind, RGB> = { cross: [244, 246, 255], open: [244, 246, 255], closed: [255, 211, 90], flame: [150, 210, 255] }
export const POINTER_EDGE: RGB = [8, 10, 20]

/* What takes the thing he has with him glows: so far about it, about her, from so dim to so bright, brighter under the pointer, one breath in so long. */
export const PLACES = { r: 16, her: 54, dim: 0.25, lit: 0.5, on: 0.65, breathS: 2.4 } as const

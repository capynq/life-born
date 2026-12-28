import type { RGB } from '../base/math'
import { IRON, LIFE, WATER } from '../scan/scan.constants'

/* What one wants to know of a world, in the order it is always shown in. */
export const ORDER = ['water', 'leaf', 'house'] as const
export type Round = (typeof ORDER)[number]
/* What else a dead one may have that is worth the way. */
export type More = 'gas' | 'iron'

interface Icon {
  large: readonly string[]
  small: readonly string[]
  c: RGB
}

export const ICONS: Record<Round | More, Icon> = {
  water: {
    large: ['....#....', '...###...', '...###...', '..#####..', '.#######.', '.#######.', '.#######.', '.#######.', '..#####..'],
    small: ['...#...', '..###..', '..###..', '.#####.', '.#####.', '.#####.', '..###..'],
    c: WATER,
  },
  leaf: {
    large: ['.....####', '...######', '..#######', '.######.#', '.#####.##', '.####.###', '.###.###.', '.#.####..', '#........'],
    small: ['....###', '..#####', '.####.#', '.###.##', '.##.##.', '.#.##..', '#......'],
    c: LIFE,
  },
  house: {
    large: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.###.###.', '.##...##.', '.##...##.'],
    small: ['...#...', '..###..', '.#####.', '#######', '.#####.', '.##.##.', '.##.##.'],
    c: [255, 206, 122],
  },
  gas: {
    large: ['....#....', '...##....', '...###...', '..####.#.', '.###.###.', '.##...##.', '.##...##.', '..##.##..', '...###...'],
    small: ['...#...', '..##...', '..###..', '.###.#.', '.#..##.', '.#...#.', '..###..'],
    c: [255, 176, 84],
  },
  iron: {
    large: ['.#######.', '##.....##', '#.#...#.#', '#.......#', '#.......#', '#.......#', '#.#...#.#', '##.....##', '.#######.'],
    small: ['.#####.', '#.....#', '#.#.#.#', '#.....#', '#.#.#.#', '#.....#', '.#####.'],
    c: IRON,
  },
}

/* A round's radius and how far the next one stands off, large at a look and small for good; from this radius on it bears its large picture. */
export const SIZES = { large: { r: 10, apart: 25 }, small: { r: 6, apart: 14 }, from: 8 } as const

/* The dark in a round; what is not there: how pale its picture and how thin its ring, and the small cross at its foot with the dark behind that; one nothing is known of yet, in so many dots and with the outline of its picture, which swells and pales once in so many seconds by such a part. */
export const LOOKS = { back: [10, 16, 34] as RGB, deep: 0.8, none: [122, 128, 150] as RGB, faint: 0.62, thin: 0.42, cross: [206, 212, 230] as RGB, open: [130, 236, 232] as RGB, dots: 10, waits: 0.8, breath: { s: 3.2, much: 0.45 }, glow: 7, shines: 0.45 } as const
export const CROSS = ['#.#', '.#.', '#.#'] as const

/* The answer to a look: how soon each round comes after the one before it and how fast, how long they stand large once she looks away, and how long they take to their place. */
export const ANSWERS = { next: 0.16, comes: 0.22, stays: 2.6, goes: 0.5 } as const

/* A world with nothing to find out answers so soon. */
export const AT_ONCE = 0.22

/* Where they stand: so clear of a disc, and more where a sign of a place stands beside it; in a picture from this height on, to which one looks from her; none where the disc is wider than this share of the picture's height. */
export const STAND = { clear: 4, sign: 11, top: 6, word: 13, side: 6, her: 15, foot: 60, keys: { wide: 332, low: 38 }, wide: [1.2, 1.8], dim: 0.85 } as const

/* A small one goes no further than this from its place, and each so eagerly, by the second, to where it hides nothing; so much of a disc, by its radius, is kept free to either side of its middle. */
export const MOVES = { small: 46, eager: 9, disc: 0.7 } as const

/* The ring round what he goes for: from this radius on only its line is taken, in so many parts, and so thick. */
export const RIMS = { least: 22, parts: 14, thick: 3 } as const

/* The answer to the last look stands in the picture of his wish so long, in seconds. */
export const KEEPS = 9

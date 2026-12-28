import type { RGB } from '../../base/math'
import { KEYS } from '../../flight/keys.constants'

export type Picture = 'wilted' | 'green' | 'flask' | 'plate' | 'drop' | 'leaf' | 'sun' | 'bands' | 'weld' | 'from' | 'sputter' | 'bend' | 'leak' | 'lean' | 'well' | 'globe'

/* What a gauge answers with, in cells. */
export const PICTURES: Record<Picture, { rows: readonly string[]; c: RGB }> = {
  wilted: { rows: ['...###...', '..#...#..', '.##....#.', '#.#....##', '..#...#.#', '..#......', '..#......', '.###.....', '#####....'], c: [204, 164, 96] },
  green: { rows: ['....##...', '.##.##...', '####.#...', '.###.#.##', '...#####.', '.....##..', '....#....', '..#####..', '...###...'], c: [150, 226, 110] },
  flask: { rows: ['..#####..', '.#.....#.', '#.......#', '#.......#', '#..#..#.#', '#########', '#########', '.#######.', '..#####..'], c: [246, 164, 84] },
  plate: { rows: ['.#######.', '##.....##', '#.#...#.#', '#.......#', '#.......#', '#.#...#.#', '##.....##', '.#######.'], c: [230, 200, 160] },
  drop: { rows: ['...#...', '...#...', '..###..', '.#####.', '.#####.', '#######', '#######', '.#####.', '..###..'], c: [120, 206, 255] },
  leaf: { rows: ['......##.', '..######.', '.####.##.', '.###.###.', '.##.####.', '.#.####..', '..####...', '.#.......', '#........'], c: [140, 230, 110] },
  sun: { rows: ['....#....', '.#.....#.', '...###...', '..#####..', '#.#####.#', '..#####..', '...###...', '.#.....#.', '....#....'], c: [255, 226, 130] },
  bands: { rows: ['...###...', '.#######.', '.........', '#########', '#########', '.........', '#########', '.#######.', '...###...'], c: [255, 206, 140] },
  weld: { rows: ['....#....', '...##....', '...###...', '..##.##..', '..##.##..', '...###...', '.........', '####.####', '####.####'], c: [255, 196, 96] },
  from: { rows: ['...#...', '..##...', '.######', '#######', '.######', '..##...', '...#...'], c: [255, 220, 120] },
  sputter: { rows: ['....#....', '#..##..#.', '...###...', '..#.###..', '..###.#..', '.....##..', '.##....#.', '..##.##..', '.........'], c: [255, 140, 84] },
  bend: { rows: ['..####...', '.#....#..', '#......#.', '#......#.', '#....###.', '#.....#..', '#........', '#........', '#........'], c: [255, 180, 96] },
  leak: { rows: ['.##......', '#..#..#..', '#..#.....', '.##...##.', '.....#..#', '..#..#..#', '......##.', '#........', '...#.....'], c: [170, 236, 255] },
  lean: { rows: ['......#..', '.....##..', '....###..', '...####..', '..####...', '.#.##....', '#...#....', '.....#...', '#########'], c: [255, 180, 96] },
  well: { rows: ['........#', '.......##', '......##.', '#....##..', '##..##...', '.####....', '..##.....'], c: [144, 220, 212] },
  globe: { rows: ['...###...', '.##...##.', '.#.....#.', '#.......#', '#.......#', '#.......#', '.#.....#.', '.##...##.', '...###...'], c: [150, 190, 255] },
}

export const NAMES = { air: 'air', fuel: 'fuel', hull: 'hull', engine: 'engine', fins: 'fin', window: 'window', legs: 'leg', time: 'time', slow: 'slow' } as const

/* Where the parts are on the little ship, from the middle of its window. */
export const ON_HULL = { engine: [0, 6], fins: [6, 3], window: [0, -4], legs: [-7, 10] } as const

/* The key that goes from one gauge to the next. */
export const ASK = KEYS.ship[0]

/* Below `low` a tank is wished for before all else, until it is over `well`; below `bare` it goes before another that is low too; below `gasps` air goes before a wound and the dark; in his first mending only below `last`. Asked by the keys a gauge stays so long, and shut by them the next one opens for so long `again`, and under a pointer that `rests`; and so strong is a mark in the picture. The broken corner of her window answers within `crack` of the picture's height, to one who rests there so long. */
export const ANSWER = { low: 0.3, bare: 0.08, gasps: 0.12, last: 0.03, well: 0.36, asked: 8, again: 4, rests: 6, mark: 0.85, crack: 0.1, still: 0.5, near: 0.6 } as const

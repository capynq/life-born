import type { RGB } from '../../base/math'
import { KEYS } from '../../flight/keys.constants'

export type Picture = 'wilted' | 'green' | 'flask' | 'plate' | 'drop' | 'leaf' | 'sun' | 'bands' | 'weld' | 'scan' | 'from' | 'sputter' | 'bend' | 'leak' | 'lean' | 'well' | 'globe'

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
  scan: { rows: ['...#####...', '.##.....##.', '#...###...#', '#...###...#', '#...###...#', '.##.....##.', '...#####...'], c: [130, 236, 232] },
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

/* Below `low` a gauge asks for help; it speaks up by itself for so many seconds, leaves so many for other things before the next does, and again once one has found what helps; asked by the keys it stays so long; and so strong is a mark in the picture. What is wanted stands so far apart and over the foot of the picture, a world in it so many cells round its middle; it stands there for `shows` seconds, and comes back after `away`, for her hull the first time after `first`; air or fuel that sinks below `low` is told at once, and again when it was over `well` in between. The broken corner of her window answers within `crack` of the picture's height, to one who rests there so long. */
export const ANSWER = { low: 0.3, well: 0.36, speaks: 6, asked: 8, waits: 2.5, rests: 14, mark: 0.85, gap: 5, foot: 12, world: 4, crack: 0.1, still: 0.5, eager: 9, near: 0.6, shows: 7, away: 45, first: 20 } as const

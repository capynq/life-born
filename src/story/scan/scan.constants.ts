import type { RGB } from '../base/math'
import { PICTURES } from '../dash/answer/answer.constants'
import type { Need, Part } from '../flight/needs'
import type { Model } from './holo/models'

/* The light of the glass itself, of what is iron, water, alive or hurt, and of the letters of her age. */
export const GLASS: RGB = [130, 236, 232]
export const IRON: RGB = [255, 178, 112]
export const WATER: RGB = [120, 206, 255]
export const LIFE: RGB = [150, 240, 130]
export const HURT: RGB = [255, 150, 120]
export const AGE_INK: RGB = [255, 236, 200]
export const EDGE: RGB = [8, 12, 24]

/* What a look ends with, once all of it is told: a small tick, and how fast it comes. */
export const DONE = { rows: PICTURES.well.rows, c: PICTURES.well.c, gap: 5, s: 0.25, glow: 13 } as const

/* How far the glass reaches on foot and from the ship, how far before him he holds it, and how far she sees before her nose. */
export const REACH = { foot: 120, low: 130, arm: 11, breast: 11, nose: 30 } as const

/* Seconds until a part has told, until the whole ship stands up, how long that takes, when her age is written, and how long the first time lasts. */
export const TELLS = { part: 0.9, whole: 1.9, grows: 1.1, age: 1, writes: 0.7, first: 6.5, parts: 3, uses: 0.4 } as const

/* So long her light has to lie on a thing until it has told. */
export const partOf = ({ part = TELLS.part }: { readonly part?: number }): number => part

/* The world about the old ship while she stands there whole: how much darker, and from where to where that begins. */
export const DUSK = { deep: 0.52, from: 34, to: 150, pace: 2.6 } as const

/* The drawings of light, in cells: a thing's, the ship's as it rises, and how high over the wreck. */
export const SIZE = { thing: 19, from: 18, ship: 54, over: 82, turn: 0.7 } as const

export const WORDS = { ship: 'ship', lens: 'lens', iron: 'iron', water: 'water', life: 'life', gleam: 'gleam', knob: 'seam', print: 'print', hoops: 'spring', glove: 'glove', line: 'line', rod: 'spark', mask: 'kin', cloak: 'wind', age: '41 billion years' } as const

/* What stones can be made of, each with the colour of its own light. */
export const STUFF = {
  silicon: [232, 214, 178],
  sulfur: [246, 232, 96],
  copper: [106, 226, 178],
  nickel: [196, 214, 236],
  carbon: [176, 180, 206],
  calcium: [250, 244, 236],
  magnesium: [206, 226, 190],
  ice: [190, 232, 255],
} as const satisfies Record<string, RGB>

/* What grows only on small islands, a leap from any shore. */
export const RARE = { cobalt: [96, 150, 255], titanium: [236, 220, 255], uranium: [170, 255, 110] } as const satisfies Record<string, RGB>

/* The old ship tells in three parts; `u` runs to her nose, `up` over the ground. */
export const OLD: readonly { id: string; u: number; up: number; r: number; model: Model; word: string }[] = [
  { id: 'old-nose', u: 0.74, up: 9, r: 13, model: 'nose', word: 'patched' },
  { id: 'old-window', u: 0.3, up: 15, r: 12, model: 'dome', word: 'empty' },
  { id: 'old-engine', u: -0.62, up: 8, r: 13, model: 'nozzle', word: 'cold' },
]

/* How the names of her own broken parts begin. */
export const OWN_ID = 'own-'

export const OWN: Record<Part, { model: Model; word: string }> = {
  engine: { model: 'nozzle', word: 'engine' },
  fins: { model: 'pod', word: 'fin' },
  window: { model: 'dome', word: 'window' },
  legs: { model: 'leg', word: 'leg' },
}

/* The gauge a thing would fill. */
export const SIGNS: Record<Need, { rows: readonly string[]; c: RGB }> = {
  hull: { rows: ['.#######.', '##.....##', '#.#...#.#', '#.......#', '#.......#', '#.#...#.#', '##.....##', '.#######.'], c: [230, 200, 160] },
  fuel: { rows: ['....#....', '...##....', '...###...', '..####.#.', '.###.###.', '.##...##.', '.##...##.', '..##.##..'], c: [255, 176, 84] },
  air: { rows: ['..###....', '.#...#...', '.#...#.#.', '.#...##.#', '..###..#.', '...##....', '..#..#...', '...##....'], c: [170, 236, 255] },
}

/* A key that was only tapped lets the light stand for so many seconds. */
export const LINGERS = 0.6

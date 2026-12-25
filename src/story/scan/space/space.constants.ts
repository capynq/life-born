import type { RGB } from '../../base/math'
import type { Need } from '../../flight/needs'
import type { Model } from '../holo/models'
import { GLASS, IRON, LIFE, STUFF, WATER, WORDS } from '../scan.constants'

/* How far her light goes, as a share of the picture's height, before and after she has grown her eye; how much of a large body's near side it lies on, in cells, and how deep it goes into one she is over. */
export const REACH = { weak: 0.35, share: 0.58, least: 4, most: 30, over: 46 } as const

/* A stone is told apart from this size on, in cells, and by the light only this near. */
export const STONE = { least: 2.4, zoom: 0.3, more: 2 } as const

/* The dark station under her light, in its own cells, and never less than so many cells of the picture. */
export const STATION = { x: 60, r: 90, least: 9 } as const

/* Where her light begins, in her own lengths before her middle. */
export const NOSE = 0.52

export interface Tell {
  model: Model
  c: RGB
  word: string
  /* The gauge it can fill, only where that truly works. */
  use?: Need
}

const HOT: RGB = [255, 138, 84]
const HAZE: RGB = [206, 200, 226]
const GAS: RGB = [255, 206, 140]
const SUN: RGB = [255, 226, 130]

export const TELL = {
  sun: { model: 'star', c: SUN, word: 'helium', use: 'fuel' },
  gas: { model: 'bands', c: GAS, word: 'hydrogen', use: 'fuel' },
  haze: { model: 'globe', c: HAZE, word: 'no ground' },
  hot: { model: 'globe', c: HOT, word: 'too hot' },
  lava: { model: 'globe', c: HOT, word: 'molten' },
  life: { model: 'sprout', c: LIFE, word: WORDS.life, use: 'air' },
  water: { model: 'drop', c: WATER, word: WORDS.water, use: 'air' },
  iron: { model: 'plate', c: IRON, word: WORDS.iron, use: 'hull' },
  ice: { model: 'globe', c: STUFF.ice, word: 'ice' },
  rock: { model: 'globe', c: GLASS, word: 'rock' },
  silent: { model: 'drum', c: GLASS, word: 'silent' },
} as const satisfies Record<string, Tell>

/* Her world answers with the old ship as she once was, and with no word, until she was read. */
export const OLD_SHIP: Tell = { model: 'ship', c: GLASS, word: '' }

/* What the stones of a belt are made of, the first now and then. */
export const ROCKS = { iron: IRON, nickel: STUFF.nickel, silicon: STUFF.silicon, ice: STUFF.ice } as const

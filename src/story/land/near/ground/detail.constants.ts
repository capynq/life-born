import type { MatName } from '../../../../render/closer/mats.constants'

/* What the ground is like from near: each stuff has its own small things. */
export type Stuff = 'grass' | 'dry' | 'sand' | 'rock' | 'snow' | 'leaf' | 'bark' | 'water' | 'thatch' | 'plain'

export const STUFFS: readonly Stuff[] = ['plain', 'grass', 'dry', 'sand', 'rock', 'snow', 'leaf', 'bark', 'water', 'thatch']

export const MADE_OF: Readonly<Record<Exclude<Stuff, 'plain'>, readonly MatName[]>> = {
  grass: ['grassA', 'grassB', 'grassC', 'meadow', 'moss', 'garden', 'turf', 'cropA', 'cropB', 'cropC', 'cropD', 'reed'],
  dry: ['dry'],
  sand: ['wetSand', 'sand', 'sandDark', 'mud', 'path', 'ash', 'rubble', 'ballast', 'furrow'],
  rock: ['rockA', 'rockB', 'rockC', 'stoneA', 'stoneB', 'stoneDark', 'cobble'],
  snow: ['snow', 'snowDark', 'seaIce'],
  leaf: ['leafA', 'leafB', 'leafC', 'hedge', 'blossom', 'palm', 'conifer', 'coniferDark', 'coralA', 'coralB', 'kelp'],
  bark: ['trunk', 'timber', 'timberDark'],
  thatch: ['thatch', 'thatchDark'],
  water: ['deep', 'sea', 'shallow', 'river'],
}

/* So many cells of ground after which the small things repeat; a power of two. */
export const TILE = 64

/* How far the rim of a cell wanders, in cells, and over how many cells it does so. */
export const WANDER = { far: 0.62, over: 1.9, frays: 0.3 } as const

/* The most a small thing is lighter or darker than its ground, in 256ths. */
export const MOST = 120

/* Small things a cell of ground: how many, how large in cells, and how much lighter or darker, in 256ths. */
export const GRASS = { many: 0.62, tall: [1, 2.5], wide: 0.34, lean: 0.8, light: 46, dark: 40 } as const
export const TUFT = { many: 0.16, tall: [0.8, 1.8], wide: 0.3, lean: 0.9, light: 40, dark: 38 } as const
export const PEBBLE = { sand: { many: 0.045, r: [0.22, 0.6] }, dry: { many: 0.05, r: [0.22, 0.55] }, rock: { many: 0.07, r: [0.25, 0.8] }, light: 44, dark: 62 } as const
export const STRAW = { many: 0.9, long: [1.4, 4], wide: 0.24, lean: 0.35, light: 40, dark: 46 } as const
export const LEAF = { many: 0.95, r: [0.45, 0.85], light: 34, dark: 46 } as const
export const GRAIN: Readonly<Record<Stuff, number>> = { plain: 5, grass: 9, dry: 12, sand: 13, rock: 13, snow: 7, leaf: 7, bark: 10, water: 0, thatch: 8 }
export const CRACK = { many: 0.035, long: [1.5, 5], dark: 50, light: 26 } as const
export const RIPPLE = { many: 0.05, long: [1.4, 4.5], light: 22, dark: 14 } as const
/* What light and dark mix in: a warm white, and the blue of shade. */
export const LIGHT = 0xffcdf6ff
export const DARK = 0xff34202a

/* So many blades or stones are drawn between two looks at the clock. */
export const LOOKS = 16

import { C } from '../../render/palette'

/* Five inks of one material: outline, shadow, middle, light, highlight. */
export type Ramp = readonly [number, number, number, number, number]

export const SKINS = {
  moss: [C.taiga, C.jungle, C.forest, C.grass, C.sulfur],
  olive: [C.taiga, C.jungle, C.toxic, C.sulfur, C.sand],
  sage: [C.taiga, C.jungle, C.tundra, C.haze, C.mist],
  sea: [C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.ice],
  teal: [C.indigo, C.indigo, C.teal, C.cyan, C.ice],
  frost: [C.navy, C.steel, C.glacier, C.snow, C.white],
  pale: [C.slate, C.haze, C.mist, C.snow, C.white],
  grey: [C.deep, C.slate, C.steel, C.haze, C.mist],
  slate: [C.abyss, C.navy, C.slate, C.steel, C.haze],
  coral: [C.maroon, C.rust, C.ember, C.peach, C.starPale],
  peach: [C.rust, C.ember, C.peach, C.sand, C.starPale],
  sand: [C.maroon, C.ochre, C.desert, C.sand, C.starPale],
  tan: [C.maroon, C.darkRock, C.ochre, C.desert, C.sand],
  bark: [C.crust, C.maroon, C.darkRock, C.rockyDust, C.rock],
  brown: [C.crust, C.maroon, C.rust, C.ochre, C.desert],
  plum: [C.plum, C.plum, C.violet, C.orchid, C.mist],
  rose: [C.plum, C.violet, C.orchid, C.peach, C.starPale],
  gold: [C.rust, C.ochre, C.starYellow, C.starPale, C.white],
  red: [C.crust, C.starDeepRed, C.starRed, C.ember, C.peach],
  sky: [C.indigo, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue],
  bone: [C.darkRock, C.rock, C.sand, C.starPale, C.white],
  ink: [C.void, C.abyss, C.deep, C.navy, C.slate],
  orange: [C.maroon, C.starRed, C.starOrange, C.starYellow, C.starPale],
  iron: [C.abyss, C.navy, C.steel, C.haze, C.snow],
  glow: [C.starOrange, C.starYellow, C.starPale, C.white, C.white],
  throat: [C.crust, C.crust, C.crust, C.maroon, C.maroon],
} as const satisfies Record<string, Ramp>

export type SkinName = keyof typeof SKINS

/* The one pale belly, muzzle or mask that goes with a coat. */
export const PALER: Readonly<Partial<Record<SkinName, SkinName>>> = { brown: 'sand', bark: 'sand', grey: 'pale', slate: 'grey', plum: 'rose' }

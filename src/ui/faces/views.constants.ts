import { C } from '../../render/palette'
import type { HomeKind } from '../shieldCharges.constants'

/* The views behind a people (LB-134), in palette inks. Each home has three moods, day, night and dusk; under the ice there is only one. */
type Bands = readonly [number, number, number]

export const SKY_BANDS: Readonly<Record<Exclude<HomeKind, 'ice'>, readonly [Bands, Bands, Bands]>> = {
  land: [
    [C.indigo, C.teal, C.cyan],
    [C.deep, C.indigo, C.teal],
    [C.navy, C.maroon, C.rust],
  ],
  sea: [
    [C.oceanMid, C.ocean, C.oceanShallow],
    [C.deep, C.oceanMid, C.ocean],
    [C.navy, C.plum, C.violet],
  ],
  desert: [
    [C.indigo, C.teal, C.rock],
    [C.deep, C.plum, C.rust],
    [C.maroon, C.rust, C.ember],
  ],
}
export const ICE_BANDS = [C.teal, C.indigo, C.oceanDeep, C.abyss] as const
export const SUN_INK: Readonly<Record<Exclude<HomeKind, 'ice'>, readonly [number, number, number]>> = {
  land: [C.starPale, C.mist, C.starYellow],
  sea: [C.white, C.mist, C.peach],
  desert: [C.starPale, C.starPale, C.starPale],
}
export const NIGHT = 1
export const DUSK = 2
export const STAR_INKS = [C.steel, C.mist] as const
export const PLANKTON_INKS = [C.cyan, C.ice, C.teal] as const
export const LAMP_INKS = [C.ochre, C.rust, C.starYellow] as const

/* Two rows of towers, the far one first: its wall, the row its feet stand on and how much its height varies. */
export const TOWER_ROWS = [
  { wall: C.navy, foot: 46, tall: 24 },
  { wall: C.deep, foot: 52, tall: 18 },
] as const

/* The rocket as rows from its nose down, each `half` pixels to the sides, and the picture row it starts on. */
export const ROCKET = {
  top: 5,
  rows: 'w w wwm wbm wwm wwm wwm rwwmr rwwmr yyy ooo',
  inks: { w: C.white, m: C.mist, b: C.oceanShallow, r: C.starRed, y: C.starYellow, o: C.starOrange },
  smokeTop: 16,
  smokeFoot: 44,
} as const

/* What stars, worlds and suns a ship's window shows. */
export const WINDOW_STARS = [C.slate, C.slate, C.steel, C.haze, C.white, C.starBlue] as const
export const HOME_TONES: Readonly<Record<HomeKind, { dark: number; ground: number; land: number; glint: number }>> = {
  sea: { dark: C.oceanDeep, ground: C.ocean, land: C.oceanShallow, glint: C.ice },
  land: { dark: C.taiga, ground: C.ocean, land: C.grass, glint: C.oceanShallow },
  ice: { dark: C.steel, ground: C.glacier, land: C.snow, glint: C.white },
  desert: { dark: C.maroon, ground: C.ochre, land: C.desert, glint: C.ochre },
}
export const FAR_SUNS = [
  { halo: C.starOrange, rim: C.starYellow, core: C.starPale },
  { halo: C.starRed, rim: C.starOrange, core: C.starYellow },
  { halo: C.ocean, rim: C.starBlue, core: C.starWhiteBlue },
] as const
/* How large home looks from the window, by what this people sees there; NEBULA_SIGHT also has a cloud. */
export const HOME_RADIUS = [11, 11, 8, 7, 14] as const
export const NEBULA_SIGHT = 3

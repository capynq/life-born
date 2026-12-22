import type { HomeKind } from './shieldCharges.constants'

/* The outline of a shield (LB-134): half its width from the middle, row by row, at the two emblem sizes (EMBLEM_LARGE, EMBLEM_SMALL). Sea is a round shield, land a pointed one, ice an egg, desert a stretched hide; a people that broke away flies a banner, torn at the foot by `cut` (half the width of the gap). */
export type ShieldForm = HomeKind | 'banner'

export interface FormArt {
  large: readonly number[]
  small: readonly number[]
}

export const FORMS: Readonly<Record<ShieldForm, FormArt>> = {
  sea: { large: [4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6, 5, 3], small: [2.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 2.5] },
  land: { large: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3, 1], small: [3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 2.5, 1.5] },
  ice: { large: [3, 4, 5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 3], small: [2.5, 3.5, 3.5, 3.5, 3.5, 3.5, 2.5, 1.5] },
  desert: { large: [7, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 5, 2], small: [3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 1.5] },
  banner: { large: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7], small: [3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5] },
}

export const BANNER_CUT: FormArt = {
  large: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4],
  small: [0, 0, 0, 0, 0, 0, 0, 1],
}

/* Where a charge's top left pixel sits, on a shield and (a row lower, under the bar) on a banner. */
export const CHARGE_AT = {
  large: { x: 2, shield: 3, banner: 4 },
  small: { x: 1, shield: 1, banner: 2 },
} as const

export type ShieldPixel = readonly [x: number, y: number, hex: string]

/* The gem a people wears at the foot of its shield once it lives among the stars. */
export const GEM: Readonly<Record<'large' | 'small', readonly ShieldPixel[]>> = {
  large: [[6, 13, '#ffd27a'], [7, 13, '#ffd27a'], [6, 14, '#ff9f43'], [7, 14, '#ff9f43']],
  small: [[3, 7, '#ffd27a']],
}

/* The white bar across the top of a banner, row by row. */
export const BAR: Readonly<Record<'large' | 'small', readonly string[]>> = {
  large: ['#f4f6ff', '#c0cbdc'],
  small: ['#f4f6ff'],
}

/* The crack down the shield of a people that is gone. */
export const CRACK: Readonly<Record<'large' | 'small', readonly (readonly [number, number])[]>> = {
  large: [[8, 0], [8, 1], [7, 2], [7, 3], [7, 4], [8, 5], [8, 6], [8, 7], [7, 8], [7, 9], [7, 10], [8, 11], [8, 12]],
  small: [[4, 0], [4, 1], [3, 2], [3, 3]],
}

export const VOID_HEX = '#05060b'

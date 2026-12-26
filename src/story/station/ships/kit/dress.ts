import type { RGB } from '../../../base/math'
import { dyesOf, type Dyes } from '../../look/yard/inks'
import type { Nature, Shipwrights } from '../people'
import { BONES, SECONDS, SHADES, SKINS } from './dress.constants'

type Ramp = readonly RGB[]

/* How their plates lie: in staggered hoops, long planks, scales one over another, six-sided, thick slabs of armour, small tiles, or grown in one. */
export type Tiling = 'hoop' | 'plank' | 'scale' | 'hex' | 'slab' | 'tile' | 'shell'

/* What all ships of a people have on them. */
export interface Dress {
  /* The body Explore draws their ships with. */
  shape: number
  skin: Ramp
  second: Ramp
  bone: Ramp
  shade: Ramp
  dyes: Dyes
  sign: readonly string[]
  tiling: Tiling
  mark: number
  fin: number
  engines: number
  nature: Nature
  warlike: boolean
  era: number
}

export const dressOf = ({ family: { body, metal, mark, fin, engines }, dye, sign, nature, warlike, era }: Shipwrights, tiling: Tiling): Dress => ({
  shape: body, skin: SKINS[metal], second: SECONDS[metal], bone: BONES[metal], shade: SHADES[metal], dyes: dyesOf(dye), sign, tiling, mark, fin, engines, nature, warlike, era,
})

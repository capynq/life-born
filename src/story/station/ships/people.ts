import type { RGB } from '../../base/math'
import type { Family } from '../../../render/ships/family'

export type Nature = 'ice' | 'sea' | 'desert' | 'land'
/* What a ship is built for. */
export type Purpose = 'builder' | 'freighter' | 'colony' | 'warship'
export const PURPOSES: readonly Purpose[] = ['builder', 'freighter', 'colony', 'warship']

/* What of a people is seen in its ships: the family Explore draws them by, what its first world is like, and how it lives. */
export interface Shipwrights {
  seed: number
  family: Family
  nature: Nature
  dye: RGB
  /* Their sign, row by row. */
  sign: readonly string[]
  warlike: boolean
  /* 0 has just left its world, 1 has built ships for ages. */
  era: number
}

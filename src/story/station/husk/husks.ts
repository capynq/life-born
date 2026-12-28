import { hash } from '../../base/math'
import type { Prize } from '../loads/carry.constants'
import { FIND, FOUNDED } from './husk.constants'

/* Where a dead yard stands, and what lies in it: both by the seed of the place. */
export class Husks {
  /* `&station=yard&dead` in the address: there is one. */
  static sure = false

  static at(seed: number, empty: boolean): boolean {
    return Husks.sure || (empty && hash(seed, FOUNDED.salt) < FOUNDED.share)
  }
}

export const findOf = (seed: number): Prize => FIND.is[Math.floor(hash(seed, FOUNDED.salt + 1) * FIND.is.length)]

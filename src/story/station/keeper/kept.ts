import { hash } from '../../base/math'
import type { GuardKept } from '../kept'
import type { Kind } from '../plans/plan'
import { GUARDS } from './keeper.constants'

/* Whether a dead station has the old one, and whether that hunts him. */
export class Guards {
  /* `&guard` in the address: there is one, and it is awake. */
  static sure = false

  /* At the post, the first he comes to, only its light goes about. `been`: he has been in the post, so he knows what that was. */
  static of(kind: Exclude<Kind, 'yard'>, seed: number, been: boolean): GuardKept | undefined {
    if (Guards.sure) {
      return { hunts: true, caught: 0 }
    }
    if (kind === 'watch' || !been) {
      return { hunts: false, caught: 0 }
    }
    return hash(seed, GUARDS.salt) < GUARDS.share ? { hunts: true, caught: 0 } : undefined
  }
}

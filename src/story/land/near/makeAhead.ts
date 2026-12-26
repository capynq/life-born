import { castAhead } from './figure/cast'
import { carveAhead } from './fineCut'
import type { Near } from './near'
import { NEAR, NEAREST } from './near.constants'

const one = (fine: number): boolean => carveAhead(fine) || castAhead(fine)

/* One more drawing a frame, if there is time, for a nearness that is still to come, first the one that comes next: the zoom would stutter if all were made when they are seen. */
export function makeAhead(near: Near, until: number): void {
  let done = performance.now() > until || (near.soon > 1 && one(near.soon))
  for (let fine = NEAR.first; fine <= NEAREST.foot && !done; fine++) {
    done = one(fine)
  }
}

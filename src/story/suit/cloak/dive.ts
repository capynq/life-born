import type { Works } from '../../hands/works'
import type { Rungs } from '../../land/pilot/rungs'
import type { Will } from '../../land/will'
import type { Springs } from '../../leap/springs'
import { canSail } from './sail'

/* On her ladder Space takes him off it with the cloth that bears him. */
export function dives(will: Will, rungs: Rungs, springs: Springs, works: Works): void {
  const { pilot } = works.bench
  if (will.act && rungs.high && canSail(pilot) && springs.may(works)) {
    springs.dives(will)
    /* That press is spent: only the next one opens the cloak. */
    will.act = false
    pilot.aloft = true
  }
}

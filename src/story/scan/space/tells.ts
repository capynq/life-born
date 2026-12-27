import type { RigPrep } from '../../../render/closeBodyRig'
import type { PlanetClass } from '../../../systems/types'
import { canLand, isClouded, rungOf } from '../../land/ground/groundWorld'
import { lumpsOf } from '../../hands/yard/lumps'
import type { World } from '../../system/storySystem'
import { TELL, type Tell } from './space.constants'

/* White from afar. */
export const COLD: ReadonlySet<PlanetClass> = new Set(['frozen', 'icy-ocean'])
/* Blue from afar. */
export const WET: ReadonlySet<PlanetClass> = new Set(['ocean', 'temperate'])

/* The one thing worth knowing of a world, from its own facts: what one would find there, or why one cannot come down. */
export function tellOf(w: Pick<World, 'gas' | 'cls' | 'moon'>, prep: RigPrep): Tell {
  if (w.moon < 0) {
    if (w.gas > 0) {
      return TELL.gas
    }
    if (isClouded(prep)) {
      return TELL.hot
    }
    if (!canLand(prep)) {
      return TELL.haze
    }
    if (w.cls === 'lava') {
      return TELL.lava
    }
    if (rungOf(prep) > 0) {
      return TELL.life
    }
    if (WET.has(w.cls)) {
      return TELL.water
    }
    if (COLD.has(w.cls)) {
      return TELL.ice
    }
  }
  return lumpsOf(prep, w.moon >= 0 || w.cls === 'barren') > 0 ? TELL.iron : TELL.rock
}

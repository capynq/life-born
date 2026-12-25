import type { RigPrep } from '../../render/closeBodyRig'
import { metalTierOf, NEUTRAL_LOOK } from '../../surface/look'
import type { Ground } from '../land/ground/ground'
import type { STUFF } from './scan.constants'

export type Stuff = keyof typeof STUFF

/* Below this ice is a stone like any other. */
const ICE_K = 215

/* What the stones of a world are made of: its star's metals first, then what its weather made or left. */
export function stuffsOf({ look = NEUTRAL_LOOK, tempK }: Pick<RigPrep, 'look' | 'tempK'>, g: Pick<Ground, 'dry' | 'molten' | 'airless'>): Stuff[] {
  const metals = metalTierOf(look.metals)
  const out: Stuff[] = ['silicon', 'magnesium']
  if (metals >= 1) {
    out.push('nickel')
  }
  if (metals >= 2) {
    out.push('copper')
  }
  if (g.molten || (g.dry && !g.airless)) {
    out.push('sulfur')
  }
  if (tempK < ICE_K) {
    out.push('ice')
  } else if (!g.dry) {
    out.push('calcium', 'carbon')
  }
  return out
}

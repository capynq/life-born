import { metalTierOf, NEUTRAL_LOOK } from '../../../surface/look'
import type { RigPrep } from '../../../render/closeBodyRig'

/* Lumps of iron by how much metal the star was born with; where no air burns them up there is one more. */
const LUMPS = [0, 1, 2, 4] as const

export function lumpsOf({ look = NEUTRAL_LOOK }: Pick<RigPrep, 'look'>, airless: boolean): number {
  return LUMPS[metalTierOf(look.metals)] + (airless ? 1 : 0)
}

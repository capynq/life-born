import { hasEnvelope, isGiant } from '../../systems/formation'
import type { PlanetSpec } from '../../systems/types'
import { GAS } from './system.constants'

/* What a planet has for her tank. All that ask, the map too, ask here. */
export const gasOf = (spec: Pick<PlanetSpec, 'composition'>): number => (isGiant(spec) ? GAS.giant : hasEnvelope(spec) ? GAS.envelope : 0)

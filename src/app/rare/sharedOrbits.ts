import { hasTrojans } from '../../systems/trojans'
import type { PlanetSpec } from '../../systems/types'
import { TROJAN_TEXT } from '../../ui/trojanText.constants'

/* What the rare list calls a giant with a swarm of rocks ahead of it and one behind it on its orbit, null for any other world; `starMass` in game mass. */
export function sharedOrbitName(planet: PlanetSpec, starMass: number): string | null {
  return hasTrojans(planet, starMass) ? TROJAN_TEXT.name : null
}

import type { PlanetClass, PlanetSpec } from '../systems/types'

/* What impacts did to a world, read from how it differs from its spec: lowercase for the strip's tooltip, the card shows it in capitals. A change that left the world's class as it was (water on a lava world) is not told, because the card would name a change nobody can see. */
export function impactNote(base: PlanetSpec | undefined, planet: PlanetSpec | undefined, was?: PlanetClass, now?: PlanetClass): string | undefined {
  if (base === undefined || planet === undefined || (was !== undefined && was === now)) {
    return undefined
  }
  if (planet.bare === true) {
    return 'air worn away by impacts'
  }
  if (planet.wet === base.wet) {
    return undefined
  }
  return planet.wet ? 'oceans delivered by impacts' : 'oceans stripped by an impact'
}

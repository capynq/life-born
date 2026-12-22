import { SUPER_EARTH_MASS } from '../systems/constants'
import { specFor } from '../systems/specMemo'
import type { PlanetSpec } from '../systems/types'
import type { HomeKind } from '../ui/shieldCharges.constants'

/* The kind of world a people was born on, for the shape of its shield (LB-134). Minds rise on three classes of world only (systems/classify.ts and habitability.ts): `ocean`, `temperate` and, under the ice, `icy-ocean`. A world's class changes with its star, with impacts and by the player's hand (peoples of an old save stand on greenhouse, desert and barren worlds), so the kind is read from what never changes instead, how the world formed and where its people live:
   - ice: a people under the ice (`icy-ocean`);
   - sea: a world that is an ocean wherever its star lets water run, being icy or heavier than SUPER_EARTH_MASS (`ocean`);
   - desert: any other world that formed dry and owes its water to later impacts (a `temperate` world with "Oceans delivered by impacts");
   - land: any other world that formed wet (`temperate`). */
export function homeKindOf(planet: Pick<PlanetSpec, 'composition' | 'massEarth' | 'wet'>, underIce: boolean): HomeKind {
  if (underIce) {
    return 'ice'
  }
  if (planet.composition === 'icy' || planet.massEarth > SUPER_EARTH_MASS) {
    return 'sea'
  }
  return planet.wet ? 'land' : 'desert'
}

/* The same for the world at a place in the universe; a world the page cannot find counts as land. */
export function homeKindAt(seed: number, sysId: number, slot: number, underIce: boolean): HomeKind {
  const planet = sysId < 0 ? undefined : specFor(seed, sysId).planets.find((p) => p.index === slot)
  return planet === undefined ? 'land' : homeKindOf(planet, underIce)
}

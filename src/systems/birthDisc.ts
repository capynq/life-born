import { AU_PER_X } from './constants'
import { DISC_AGES, DISC_HEAVY_EARTHS, DISC_HILL_SHARE, DISC_LASTS_S, DISC_LASTS_WIDE_S, DISC_WIDE_AU, EARTHS_PER_SUN } from './birthDisc.constants'
import { PLANET_HOST_SHARE } from './rareBirth.constants'
import { isBrownDwarf } from './rareStars'
import { GAME_MASS_PER_SUN } from './star'
import type { PlanetSpec } from './types'

/* The disc of gas and dust a gas giant is born in (LB-144): every one has it, how wide goes by its Hill radius, how long it lasts by how wide it is. A page rule: the sim neither holds nor counts it. */

type Giant = Pick<PlanetSpec, 'composition' | 'massEarth' | 'x' | 'e'>

/* 0 `whole`, 1 `gaps`, 2 `low`, 3 `gone`. */
export type DiscAge = 0 | 1 | 2 | 3

export function bornWithDisc(planet: Pick<PlanetSpec, 'composition'>): boolean {
  return planet.composition === 'gasGiant'
}

/* How long a disc that reaches `reachAU` from its giant lasts, in game seconds. */
export function discLastsS(reachAU: number): number {
  const [from, to] = DISC_WIDE_AU
  const t = Math.min(1, Math.max(0, (2 * reachAU - from) / (to - from)))
  return DISC_LASTS_S + (DISC_LASTS_WIDE_S - DISC_LASTS_S) * t * t * (3 - 2 * t)
}

/* The share of its disc's life a giant of `age` game seconds has behind it round a star of `hostMass`, or null when it has none now or yet. */
export function discPart(planet: Giant, hostMass: number, age: number): number | null {
  if (!bornWithDisc(planet) || age < 0 || age >= DISC_LASTS_WIDE_S) {
    return null
  }
  const part = age / discLastsS(discReachAU(planet, hostMass))
  return part < 1 ? part : null
}

/* The mass of a host by the ceiling it held its giants to, that of a sun where it held them to none. */
export function hostOfCeiling(ceiling: number): number {
  return ceiling > 0 ? (ceiling * GAME_MASS_PER_SUN) / (PLANET_HOST_SHARE * EARTHS_PER_SUN) : GAME_MASS_PER_SUN
}

export function discAgeOf(part: number): DiscAge {
  return part >= 1 ? 3 : part >= DISC_AGES[2] ? 2 : part >= DISC_AGES[1] ? 1 : 0
}

/* The radius within which the giant and not its star holds things, at its nearest to the star, in AU. It weighs what its host let it take (cappedSpec). */
export function hillRadiusAU(planet: Giant, hostMass: number): number {
  const suns = Math.max(hostMass, 1e-3) / GAME_MASS_PER_SUN
  return planet.x * AU_PER_X * (1 - planet.e) * Math.cbrt(planet.massEarth / EARTHS_PER_SUN / (3 * suns))
}

/* How far from the giant its disc reaches, in AU. */
export function discReachAU(planet: Giant, hostMass: number): number {
  const [light, heavy] = DISC_HEAVY_EARTHS
  const weight = Math.min(1, Math.max(0, Math.log(planet.massEarth / light) / Math.log(heavy / light)))
  return hillRadiusAU(planet, hostMass) * (DISC_HILL_SHARE[0] + (DISC_HILL_SHARE[1] - DISC_HILL_SHARE[0]) * weight)
}

/* The share of its disc's life a lone star that never lit has behind it, or null. `mass` is in game units. */
export function dwarfDiscPart(mass: number, age: number, lone: boolean): number | null {
  return lone && isBrownDwarf(mass) && age >= 0 && age < DISC_LASTS_S ? age / DISC_LASTS_S : null
}

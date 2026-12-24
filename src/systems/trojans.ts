import { hash32 } from '../sim/rng'
import { EARTHS_PER_SUN } from './birthDisc.constants'
import { GAME_MASS_PER_SUN } from './star'
import { TROJANS } from './trojans.constants'
import type { PlanetSpec } from './types'

const UNIT = 1 / 4294967296

/* A number of its own for each giant, the same after a reload. */
export const trojanSeed = ({ m0 }: Pick<PlanetSpec, 'm0'>): number => hash32(Math.floor(m0 * 1e8), TROJANS.salt)

/* Whether two swarms share a world's orbit round a star of `starMass` (game mass). A giant marked `wide` has none. They are no belt of the system: the sim counts belts, and these are only looked at. */
export function hasTrojans(planet: Pick<PlanetSpec, 'composition' | 'massEarth' | 'e' | 'm0'> & { wide?: boolean }, starMass: number): boolean {
  if (planet.wide === true || (planet.composition !== 'gasGiant' && planet.composition !== 'iceGiant') || planet.e > TROJANS.roundE) {
    return false
  }
  return ((starMass / GAME_MASS_PER_SUN) * EARTHS_PER_SUN) / planet.massEarth > TROJANS.starOverGiant && trojanSeed(planet) * UNIT < TROJANS.share
}

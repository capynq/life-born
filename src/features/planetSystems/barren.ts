import type { Region } from '../../engine/region'
import { barrenMask } from '../../systems/formation'
import { systemOfStar } from '../../systems/seed'
import { METALS } from '../metals/state'
import { neverFields } from './forming'
import type { SystemRecord } from './types'

export const METALS_PLANETS_ID = 'metalsPlanets'

export function metalsPlanetsOn(region: Region): boolean {
  return region.featureState[METALS_PLANETS_ID] === true
}

/* Under ?metals=planets a new star's record keeps its birth Z/Z☉ and the slots its metals cannot build. Those slots take LB-64's never-formed path: hidden from the sim like a binary's orbits and carried in `never`, so the page leaves them out everywhere and nothing counts them as lost. */
export function birthFields(region: Region, id: number, record: SystemRecord): Partial<SystemRecord> {
  if (!metalsPlanetsOn(region)) {
    return {}
  }
  const { bodies } = region
  const index = bodies.indexOf(id)
  const mass = bodies.mass[index]
  const bornZ = mass > 0 ? bodies.metal[index] / mass / METALS.solar : 0
  const barren = barrenMask(region.seed, id, systemOfStar(region.seed, id).planets, bornZ)
  return { bornZ, barren, ...neverFields(record, barren) }
}

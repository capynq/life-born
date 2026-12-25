import type { RigPrep } from '../../render/closeBodyRig'
import { clamp } from '../base/math'
import { PULL } from './leap.constants'

/* How a world pulls at him, in cells a second a second: less on a light one, but never so little that he waits for the ground. */
export function pullOf({ planet }: { planet: Pick<RigPrep['planet'], 'massEarth' | 'radiusEarth'> }): number {
  const r = Math.max(0.05, planet.radiusEarth)
  const mass = planet.massEarth > 0 ? planet.massEarth : PULL.stone * r ** 3
  return PULL.earth * clamp((mass / (r * r)) ** PULL.keeps, PULL.least, PULL.most)
}

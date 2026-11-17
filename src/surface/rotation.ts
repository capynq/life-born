import type { PlanetSpec } from '../systems/types'
import { unitFrom } from './seed'

export function dayLength(planet: PlanetSpec, seed: number): number {
  const r = unitFrom(seed, 0x3d)
  if (planet.composition === 'gasGiant') {
    return 18 + 14 * r
  }
  if (planet.composition === 'iceGiant') {
    return 22 + 16 * r
  }
  return 30 + 210 * r
}

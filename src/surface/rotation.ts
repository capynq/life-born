import type { PlanetLock, PlanetSpec } from '../systems/types'
import { unitFrom } from './seed'

const RESONANCE_DAY_PER_YEAR = 2 / 3

/* The seeded day of a free world, in game seconds. A world locked to its star turns once per orbit; one in the 3:2 resonance turns three times in two orbits. */
export function dayLength(planet: PlanetSpec, seed: number, lock: PlanetLock = 'free'): number {
  if (lock === 'locked') {
    return planet.period
  }
  if (lock === 'resonant') {
    return planet.period * RESONANCE_DAY_PER_YEAR
  }
  const r = unitFrom(seed, 0x3d)
  if (planet.composition === 'gasGiant' || planet.composition === 'hotJupiter') {
    return 18 + 14 * r
  }
  if (planet.composition === 'iceGiant' || planet.composition === 'subNeptune') {
    return 22 + 16 * r
  }
  return 30 + 210 * r
}

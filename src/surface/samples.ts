import type { Composition, PlanetClass, PlanetSpec } from '../systems/types'
import { unitFrom } from './seed'
import { planetState } from '../systems/classify'
import { GAME_MASS_PER_SUN } from '../systems/star'

export const SAMPLE_CLASSES: readonly PlanetClass[] = [
  'temperate',
  'ocean',
  'desert',
  'frozen',
  'lava',
  'super-earth',
  'gas-giant',
  'ice-giant',
  'barren',
  'greenhouse',
]

export function samplePlanet(cls: PlanetClass, seed: number): PlanetSpec {
  const composition: Composition =
    cls === 'gas-giant'
      ? 'gasGiant'
      : cls === 'ice-giant'
        ? 'iceGiant'
        : cls === 'hot-jupiter'
          ? 'hotJupiter'
          : cls === 'sub-neptune'
            ? 'subNeptune'
            : cls === 'frozen'
              ? 'icy'
              : 'rocky'
  const giant = composition === 'gasGiant' || composition === 'iceGiant' || composition === 'hotJupiter'
  const wet =
    cls === 'temperate' ||
    cls === 'ocean' ||
    cls === 'greenhouse' ||
    cls === 'icy-ocean' ||
    (cls === 'super-earth' && unitFrom(seed, 0x77) < 0.5)
  const radiusEarth =
    cls === 'barren'
      ? 0.12 + 0.06 * unitFrom(seed, 0x21)
      : cls === 'greenhouse'
        ? 0.95 + 0.4 * unitFrom(seed, 0x21)
        : giant
          ? 4 + 7 * unitFrom(seed, 0x21)
          : composition === 'subNeptune'
            ? 2 + 2 * unitFrom(seed, 0x21)
            : 0.6 + 1.1 * unitFrom(seed, 0x21)
  return {
    name: `sample-${seed.toString(16)}`,
    index: 0,
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: 1,
    composition,
    massEarth: radiusEarth,
    radiusEarth,
    wet,
    moons: [],
  }
}

export function sampleClassOf(cls: PlanetClass, seed: number): PlanetClass {
  return planetState(samplePlanet(cls, seed), GAME_MASS_PER_SUN).cls
}

import type { Composition, PlanetClass, PlanetSpec } from '../systems/types'
import { unitFrom } from './seed'

export const SAMPLE_CLASSES: readonly PlanetClass[] = [
  'temperate',
  'ocean',
  'desert',
  'frozen',
  'lava',
  'super-earth',
  'gas-giant',
  'ice-giant',
]

export function samplePlanet(cls: PlanetClass, seed: number): PlanetSpec {
  const composition: Composition =
    cls === 'gas-giant' ? 'gasGiant' : cls === 'ice-giant' ? 'iceGiant' : cls === 'frozen' ? 'icy' : 'rocky'
  const giant = composition === 'gasGiant' || composition === 'iceGiant'
  const wet = cls === 'temperate' || cls === 'ocean' || (cls === 'super-earth' && unitFrom(seed, 0x77) < 0.5)
  const radiusEarth = giant ? 4 + 7 * unitFrom(seed, 0x21) : 0.6 + 1.1 * unitFrom(seed, 0x21)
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

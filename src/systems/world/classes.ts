import { axialTiltRad, generateClimate, generateSurface, samplePlanet } from '../../surface'
import type { Climate, Surface } from '../../surface/types'
import type { PlanetClass, PlanetSpec } from '../types'
import { buildLand, type Land } from './land'
import { landInputOf, type LandInput } from './landInput'

/* The worlds a lab or a test can pick (design 9): the class, the canonical temperature, whether the people live under the ice, and a heavy body. */
export interface WorldClass {
  id: string
  label: string
  cls: PlanetClass
  tempK: number
  under: boolean
  massEarth?: number
  wet?: boolean
}

export const WORLD_CLASSES: readonly WorldClass[] = [
  { id: 'temperate', label: 'Temperate', cls: 'temperate', tempK: 278, under: false },
  { id: 'ocean', label: 'Ocean', cls: 'ocean', tempK: 282, under: false },
  { id: 'desert', label: 'Desert', cls: 'desert', tempK: 330, under: false },
  { id: 'frozen', label: 'Frozen', cls: 'frozen', tempK: 255, under: false },
  { id: 'under', label: 'Under the ice', cls: 'frozen', tempK: 190, under: true },
  { id: 'heavy', label: 'Heavy super-earth', cls: 'super-earth', tempK: 282, under: false, massEarth: 4, wet: true },
]

export interface BuiltWorld {
  kind: WorldClass
  seed: number
  planet: PlanetSpec
  surface: Surface
  climate: Climate
  input: LandInput
  land: Land
}

export function classById(id: string): WorldClass {
  return WORLD_CLASSES.find((c) => c.id === id) ?? WORLD_CLASSES[0]
}

/* The planet, its canonical climate (season 0, the seed's tilt, the neutral look) and the land the model runs on. */
export function buildWorld(kind: WorldClass, seed: number): BuiltWorld {
  const base = samplePlanet(kind.cls, seed)
  const planet: PlanetSpec = { ...base, massEarth: kind.massEarth ?? base.massEarth, radiusEarth: kind.massEarth !== undefined ? Math.cbrt(kind.massEarth) * 1.1 : base.radiusEarth, wet: kind.wet ?? base.wet }
  const surface = generateSurface(planet, kind.cls, seed)
  const climate = generateClimate(surface, planet, kind.tempK, 0, axialTiltRad(seed))
  const input = landInputOf(surface, climate, kind.under)
  return { kind, seed, planet, surface, climate, input, land: buildLand(input) }
}

import { effectivePlanet } from '../systems/bombardment'
import { planetStateFor } from '../systems/classify'
import type { PlanetClass, PlanetSpec, StarLight } from '../systems/types'
import { axialTiltRad } from './season'
import { planetSeed } from './seed'

/* The globe's climate is drawn at whole buckets of this many kelvin (render/surfaceSlot.ts, ui/planetStrip.ts). */
export const CLIMATE_BUCKET_K = 5

/* What a world's canonical globe is built from (world-sim design 3.1): the planet seed, its class now, its wet and bare state, the bucket centre of its temperature, the seed's tilt and whether its light comes through a climate step. The sim's land and the page's globe read the same numbers, so both build the same cells. */
export interface GlobeInputs {
  seed: number
  cls: PlanetClass
  wet: boolean
  bare: boolean
  tempK: number
  tilt: number
  planet: PlanetSpec
}

/* The inputs of a slot from plain values the worker and the page both hold: the system's star seed, the generated planet, the host's light and the record's impact traits and climate word. */
export function globeInputsOf(starSeed: number, planet: PlanetSpec, light: StarLight, traits: number, climate: number): GlobeInputs {
  const now = traits === 0 && climate === 0 ? planet : effectivePlanet(planet, traits, climate)
  const state = planetStateFor(now, light)
  const seed = planetSeed(starSeed, planet.index)
  return { seed, cls: state.cls, wet: now.wet, bare: now.bare === true, tempK: Math.round(state.tempK / CLIMATE_BUCKET_K) * CLIMATE_BUCKET_K, tilt: axialTiltRad(seed), planet: now }
}

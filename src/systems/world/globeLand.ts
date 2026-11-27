import { generateClimate, generateSurface } from '../../surface'
import type { GlobeInputs } from '../../surface/inputs'
import type { Climate, Surface } from '../../surface/types'
import { buildLand, type Land } from './land'
import { landInputOf, type LandInput } from './landInput'
import { buildPartition, type Partition } from './partition'

/* The land of a world in the game (design 3.1), built from its globe inputs in slices so no step pays the whole build: the surface, its canonical climate (season 0, the seed's tilt, the neutral look), the land input and partition, then the regions. A pure function of the inputs and the life mode: any split of the slices gives the same land. */
export const LAND_SLICES = 4

export interface LandBuild {
  inputs: GlobeInputs
  under: boolean
  done: number
  surface: Surface | null
  climate: Climate | null
  input: LandInput | null
  partition: Partition | null
  land: Land | null
}

export function startLand(inputs: GlobeInputs, under: boolean): LandBuild {
  return { inputs, under, done: 0, surface: null, climate: null, input: null, partition: null, land: null }
}

/* Runs the next slice and returns the land once the last has run. */
export function landSlice(b: LandBuild): Land | null {
  const { inputs } = b
  switch (b.done) {
    case 0:
      b.surface = generateSurface(inputs.planet, inputs.cls, inputs.seed)
      break
    case 1:
      b.climate = generateClimate(b.surface as Surface, inputs.planet, inputs.tempK, 0, inputs.tilt)
      break
    case 2:
      b.input = landInputOf(b.surface as Surface, b.climate as Climate, b.under)
      b.partition = buildPartition(b.input.seed)
      b.surface = null
      b.climate = null
      break
    case 3:
      b.land = buildLand(b.input as LandInput, b.partition as Partition)
      b.input = null
      b.partition = null
      break
  }
  b.done = Math.min(LAND_SLICES, b.done + 1)
  return b.land
}

export function landNow(b: LandBuild): Land {
  while (b.land === null) {
    landSlice(b)
  }
  return b.land
}

export function landOfInputs(inputs: GlobeInputs, under: boolean): Land {
  return landNow(startLand(inputs, under))
}

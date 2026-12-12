import { inputsOfKey } from '../features/worlds/script'
import type { LandKey } from '../features/worlds/types'
import type { WorldLook } from '../render/closer/fromWorld'
import { generateClimate, generateSurface } from '../surface'
import type { GlobeInputs } from '../surface/inputs'
import type { Climate, Surface } from '../surface/types'
import type { Land } from '../systems/world/land'
import { landInputOf, type LandInput } from '../systems/world/landInput'
import { keyText } from './worldLands'

/* The ground a city stands on (LB-133 step 5): the Closer view reads the world's surface, its canonical climate and the land input around a site, which the page's land build lets go once the regions are made. They are made again here, for the watched world only, by the same pure functions and inputs the land was built from (season 0, the seed's tilt), one step a frame, so the coast, the rivers and the hills of the city view are the globe's own. */
interface LookBuild {
  key: string
  inputs: GlobeInputs
  under: boolean
  surface: Surface | null
  climate: Climate | null
  input: LandInput | null
}

export class CityLook {
  private build: LookBuild | null = null

  constructor(private readonly worldSeed: number) {}

  /* The look for a key and its built land, one step a call; null until the three steps are done. */
  lookOf(key: LandKey, land: Land): WorldLook | null {
    const text = keyText(key)
    if (this.build === null || this.build.key !== text) {
      this.build = { key: text, inputs: inputsOfKey(this.worldSeed, key), under: key.under === 1, surface: null, climate: null, input: null }
    }
    const b = this.build
    if (b.surface === null) {
      b.surface = generateSurface(b.inputs.planet, b.inputs.cls, b.inputs.seed)
      return null
    }
    if (b.climate === null) {
      b.climate = generateClimate(b.surface, b.inputs.planet, b.inputs.tempK, 0, b.inputs.tilt)
      return null
    }
    if (b.input === null) {
      b.input = landInputOf(b.surface, b.climate, b.under)
      return null
    }
    return { surface: b.surface, climate: b.climate, input: b.input, land, massEarth: b.inputs.planet.massEarth }
  }
}

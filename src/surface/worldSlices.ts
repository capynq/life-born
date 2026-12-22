import type { PlanetClass, PlanetSpec } from '../systems/types'
import { civFieldSlices } from './civFields'
import { paintsCiv } from './civPaint'
import { climateSlices } from './climate'
import { surfaceSlices } from './generate'
import { lifeFieldSlices, paintsLife } from './lifePaint'
import type { PlanetLook } from './look'
import type { Slices } from './slices'

/* All that a world's picture is made from, in slices, into the caches that generateSurface, generateClimate and the life and people paint read: once this has run, choosing the world in a surface slot costs next to nothing. */
export function* worldSlices(planet: PlanetSpec, cls: PlanetClass, seed: number, tempK: number, season: number, look: PlanetLook): Slices<void> {
  const surface = yield* surfaceSlices(planet, cls, seed)
  yield* climateSlices(surface, planet, tempK, season, undefined, { ...look, life: undefined, civ: undefined })
  if (paintsLife(surface, look.life)) {
    yield* lifeFieldSlices(surface)
    yield
    yield* climateSlices(surface, planet, tempK, season, undefined, { ...look, civ: undefined })
    yield
  }
  if (paintsCiv(surface, look.civ)) {
    yield* civFieldSlices(surface)
    yield
    yield* climateSlices(surface, planet, tempK, season, undefined, look)
    yield
  }
}

import { seaWorldSlices } from '../../surface/generate'
import type { Slices } from '../../surface/slices'
import type { Surface } from '../../surface/types'
import { LIES_KEPT, SEA_WORLD_WATER } from './colonies.constants'

const lies = new Map<number, Surface>()

/* The land a colony's places are chosen by. A world with seas goes by its own; any other by the seas its seed would give it, so one that dries out, freezes or loses its air keeps its colony on the old shore. */
export function* lieSlices(surface: Surface): Slices<Surface> {
  if (surface.waterFraction > SEA_WORLD_WATER) {
    return surface
  }
  const hit = lies.get(surface.seed)
  if (hit !== undefined) {
    return hit
  }
  const lie = yield* seaWorldSlices(surface.seed)
  lies.set(surface.seed, lie)
  if (lies.size > LIES_KEPT) {
    lies.delete(lies.keys().next().value as number)
  }
  return lie
}

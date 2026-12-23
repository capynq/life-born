import type { Camera } from '../render/camera'
import { pairFrameZoom } from '../render/pairPlace'
import { drawnShapeOf } from '../systems/pairOrbit'
import type { SunIndex } from '../systems/pairStars'
import type { SystemSpec } from '../systems/types'
import type { WorldLookup } from './worldLookup'

/* A star of a mid or wide pair that has worlds of its own: A alone can have them. */
export function hasOwnWorlds(lookup: Pick<WorldLookup, 'pairOf' | 'systemAround'>, starId: number, sun: SunIndex | undefined): boolean {
  return sun === 0 && lookup.pairOf(starId)?.regime !== 'close' && lookup.systemAround(starId).planets.length > 0
}

/* The zoom at which a star's system is framed (LB-137): the worlds of a lone star, or of A when it is A that is chosen; of a pair both paths with the worlds among them, for either star that has no worlds of its own as for the pair. */
export function systemZoomAt(camera: Camera, lookup: Pick<WorldLookup, 'pairOf' | 'systemAround'>, starId: number, sun?: SunIndex, spec: SystemSpec = lookup.systemAround(starId)): number {
  const pair = lookup.pairOf(starId)
  if (pair === null || hasOwnWorlds(lookup, starId, sun)) {
    return camera.systemFrameZoom(spec)
  }
  const zoom = pairFrameZoom(spec, drawnShapeOf(pair), pair.regime === 'close', Math.min(camera.viewW, camera.freeH))
  return Math.min(camera.maxZoom, Math.max(camera.minZoom, zoom))
}

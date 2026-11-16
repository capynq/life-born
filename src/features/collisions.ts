import { COLLISION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { overlaps, SpatialHash } from '../sim/spatialHash'

interface CollisionState {
  hash: SpatialHash
}

function hashOf(region: Region): SpatialHash {
  const state = region.state<CollisionState>('collisions', () => ({ hash: new SpatialHash(COLLISION.cellSize) }))
  if (!(state.hash instanceof SpatialHash)) {
    state.hash = new SpatialHash(COLLISION.cellSize)
  }
  return state.hash
}

const resolveSystem: System = {
  id: 'collisions.resolve',
  phase: 'afterDrift',
  order: 10,
  update(region: Region): void {
    const { bodies } = region
    const pairs = hashOf(region).findOverlaps(
      bodies,
      (i) => region.kinds.get(bodies.kind[i])?.collidable === true,
      null,
    )
    for (let k = 0; k < pairs.length; k += 2) {
      const i = bodies.indexOf(pairs[k])
      const j = bodies.indexOf(pairs[k + 1])
      if (i < 0 || j < 0 || !overlaps(bodies, i, j)) {
        continue
      }
      region.interactions.resolve(region, i, j)
    }
  },
}

export const collisionsFeature: Feature = defineFeature({
  id: 'collisions',
  systems: [resolveSystem],
})

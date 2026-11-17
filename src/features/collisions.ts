import { ACCRETION, COLLISION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { overlaps, SpatialHash } from '../sim/spatialHash'

interface CollisionState {
  hash: SpatialHash
}

const KIND_SLOTS = 256

function hashOf(region: Region): SpatialHash {
  const state = region.state<CollisionState>('collisions', () => ({ hash: new SpatialHash(COLLISION.cellSize) }))
  if (!(state.hash instanceof SpatialHash)) {
    state.hash = new SpatialHash(COLLISION.cellSize)
  }
  return state.hash
}

function mergeSortedPairs(lists: Uint32Array[]): Uint32Array {
  const pairs: [number, number][] = []
  for (const list of lists) {
    for (let k = 0; k < list.length; k += 2) {
      pairs.push([list[k], list[k + 1]])
    }
  }
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const out = new Uint32Array(pairs.length * 2)
  pairs.forEach(([a, b], k) => {
    out[2 * k] = a
    out[2 * k + 1] = b
  })
  return out
}

function collidableTable(region: Region): Uint8Array {
  const table = new Uint8Array(KIND_SLOTS)
  for (let kind = 0; kind < KIND_SLOTS; kind++) {
    table[kind] = region.kinds.get(kind)?.collidable === true ? 1 : 0
  }
  return table
}

export function contactPairs(region: Region): Uint32Array {
  const { bodies } = region
  const hash = hashOf(region)
  const table = collidableTable(region)
  const collidable = (i: number): boolean => table[bodies.kind[i]] === 1
  if (ACCRETION.dustDust === 'merge') {
    return hash.findOverlaps(bodies, collidable, null)
  }
  const nonDust = (i: number): boolean => collidable(i) && bodies.kind[i] !== Kind.Dust
  const dust = (i: number): boolean => collidable(i) && bodies.kind[i] === Kind.Dust
  return mergeSortedPairs([hash.findOverlaps(bodies, nonDust, null), hash.findProbeOverlaps(bodies, dust, nonDust)])
}

const resolveSystem: System = {
  id: 'collisions.resolve',
  phase: 'afterDrift',
  order: 10,
  update(region: Region): void {
    const { bodies } = region
    const pairs = contactPairs(region)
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

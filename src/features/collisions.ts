import { ACCRETION, COLLISION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, type Bodies } from '../sim/bodies'
import { toNearestImage, wrapDelta } from '../sim/period'
import { overlaps, SpatialHash, type PairSkip } from '../sim/spatialHash'

interface CollisionState {
  hash: SpatialHash
  stamp: number
  touched: Uint32Array
}

const KIND_SLOTS = 256

function stateOf(region: Region): CollisionState {
  const state = region.state<CollisionState>('collisions', () => ({ hash: new SpatialHash(COLLISION.cellSize), stamp: 0, touched: new Uint32Array(0) }))
  if (!(state.hash instanceof SpatialHash)) {
    state.hash = new SpatialHash(COLLISION.cellSize)
  }
  return state
}

function markTouched(state: CollisionState, id: number, stamp: number): void {
  if (id >= state.touched.length) {
    const next = new Uint32Array(Math.max(id + 1, state.touched.length * 2))
    next.set(state.touched)
    state.touched = next
  }
  state.touched[id] = stamp
}

function isTouched(state: CollisionState, id: number, stamp: number): boolean {
  return id < state.touched.length && state.touched[id] === stamp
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

/* Two stars touch only within starContactScale of their radius sum, which is at most starHitScale times the larger of 1 and oldHitFactor (settled stars reach less at the default, more if a tuning run sets oldHitFactor above 1), so star pairs farther apart than that leave the broadphase. */
function apartStars(bodies: Bodies, size: number): PairSkip {
  const { kind, x, y, radius } = bodies
  const scale = ACCRETION.starHitScale * Math.max(1, ACCRETION.oldHitFactor)
  return (i, j) => {
    if (kind[i] !== Kind.Star || kind[j] !== Kind.Star) {
      return false
    }
    const dx = size > 0 ? wrapDelta(x[i] - x[j], size) : x[i] - x[j]
    const dy = size > 0 ? wrapDelta(y[i] - y[j], size) : y[i] - y[j]
    const reach = scale * (radius[i] + radius[j])
    return dx * dx + dy * dy > reach * reach
  }
}

export function contactPairs(region: Region): Uint32Array {
  const { bodies } = region
  const hash = stateOf(region).hash
  const table = collidableTable(region)
  const collidable = (i: number): boolean => table[bodies.kind[i]] === 1
  const period = region.period()
  const skip = apartStars(bodies, period?.size ?? 0)
  if (ACCRETION.dustDust === 'merge') {
    return hash.findOverlaps(bodies, collidable, null, period, skip)
  }
  const nonDust = (i: number): boolean => collidable(i) && bodies.kind[i] !== Kind.Dust
  const dust = (i: number): boolean => collidable(i) && bodies.kind[i] === Kind.Dust
  return mergeSortedPairs([hash.findOverlaps(bodies, nonDust, null, period, skip), hash.findProbeOverlaps(bodies, dust, nonDust, period)])
}

const resolveSystem: System = {
  id: 'collisions.resolve',
  phase: 'afterDrift',
  order: 10,
  update(region: Region): void {
    const { bodies } = region
    const pairs = contactPairs(region)
    const state = stateOf(region)
    const stamp = ++state.stamp
    const size = region.period()?.size ?? 0
    for (let k = 0; k < pairs.length; k += 2) {
      const idI = pairs[k]
      const idJ = pairs[k + 1]
      const i = bodies.indexOf(idI)
      const j = bodies.indexOf(idJ)
      if (i < 0 || j < 0) {
        continue
      }
      if (size > 0) {
        toNearestImage(bodies, j, bodies.x[i], bodies.y[i], size)
      }
      if ((isTouched(state, idI, stamp) || isTouched(state, idJ, stamp)) && !overlaps(bodies, i, j)) {
        continue
      }
      const removals = bodies.removals
      region.interactions.resolve(region, i, j)
      if (bodies.removals !== removals) {
        markTouched(state, idI, stamp)
        markTouched(state, idJ, stamp)
      }
    }
  },
}

export const collisionsFeature: Feature = defineFeature({
  id: 'collisions',
  systems: [resolveSystem],
})

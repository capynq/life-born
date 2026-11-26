import { ACCRETION, COLLISION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, type Bodies } from '../sim/bodies'
import { toNearestImage, wrapDelta } from '../sim/period'
import { overlaps, SpatialHash, type PairSkip } from '../sim/spatialHash'
import { DeferredPairs } from './collisionQueue'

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

/* Two stars touch only within starContactScale of their radius sum, which is at most starHitScale times the larger of 1 and oldHitFactor (settled stars reach less at the default, more if a tuning run sets oldHitFactor above 1), so star pairs farther apart than that cannot interact. The test reads the columns at each call: the resolve pass may grow them. */
function starsApart(bodies: Bodies, i: number, j: number, size: number): boolean {
  if (bodies.kind[i] !== Kind.Star || bodies.kind[j] !== Kind.Star) {
    return false
  }
  const dx = size > 0 ? wrapDelta(bodies.x[i] - bodies.x[j], size) : bodies.x[i] - bodies.x[j]
  const dy = size > 0 ? wrapDelta(bodies.y[i] - bodies.y[j], size) : bodies.y[i] - bodies.y[j]
  const reach = ACCRETION.starHitScale * Math.max(1, ACCRETION.oldHitFactor) * (bodies.radius[i] + bodies.radius[j])
  return dx * dx + dy * dy > reach * reach
}

const deferredByRegion = new WeakMap<Region, DeferredPairs>()

function deferredOf(region: Region): DeferredPairs {
  let deferred = deferredByRegion.get(region)
  if (deferred === undefined) {
    deferred = new DeferredPairs()
    deferredByRegion.set(region, deferred)
  }
  return deferred
}

/* The broadphase drops star pairs that are apart, and keeps them aside so the resolve pass can put one back if a star of it moves first. */
function apartStars(bodies: Bodies, size: number, deferred: DeferredPairs): PairSkip {
  return (i, j) => {
    if (!starsApart(bodies, i, j, size)) {
      return false
    }
    deferred.add(bodies.id[i], bodies.id[j])
    return true
  }
}

export function contactPairs(region: Region): Uint32Array {
  const { bodies } = region
  const hash = stateOf(region).hash
  const table = collidableTable(region)
  const collidable = (i: number): boolean => table[bodies.kind[i]] === 1
  const period = region.period()
  const deferred = deferredOf(region)
  deferred.reset()
  const skip = apartStars(bodies, period?.size ?? 0, deferred)
  if (ACCRETION.dustDust === 'merge') {
    return hash.findOverlaps(bodies, collidable, null, period, skip)
  }
  const nonDust = (i: number): boolean => collidable(i) && bodies.kind[i] !== Kind.Dust
  const dust = (i: number): boolean => collidable(i) && bodies.kind[i] === Kind.Dust
  return mergeSortedPairs([hash.findOverlaps(bodies, nonDust, null, period, skip), hash.findProbeOverlaps(bodies, dust, nonDust, period)])
}

interface Pass {
  region: Region
  state: CollisionState
  deferred: DeferredPairs
  stamp: number
  size: number
}

function starMoved(pass: Pass, id: number, low: number, high: number): void {
  const { bodies } = pass.region
  const index = bodies.indexOf(id)
  if (index >= 0 && bodies.kind[index] === Kind.Star) {
    pass.deferred.moved(id, low, high)
  }
}

/* One listed pair at its turn. A star pair apart now is passed over untouched, as the prefilter would have; any star moved here (an absorbed meal shifts and grows it, the seam relabels it) puts its dropped pairs that come later back in line, so the pass resolves what the full list would. */
function resolvePair(pass: Pass, idI: number, idJ: number): void {
  const { region, state, stamp, size } = pass
  const { bodies } = region
  const i = bodies.indexOf(idI)
  const j = bodies.indexOf(idJ)
  if (i < 0 || j < 0 || starsApart(bodies, i, j, size)) {
    return
  }
  if (size > 0) {
    const x = bodies.x[j]
    const y = bodies.y[j]
    toNearestImage(bodies, j, bodies.x[i], bodies.y[i], size)
    if (bodies.x[j] !== x || bodies.y[j] !== y) {
      starMoved(pass, idJ, idI, idJ)
    }
  }
  if ((isTouched(state, idI, stamp) || isTouched(state, idJ, stamp)) && !overlaps(bodies, i, j)) {
    return
  }
  const removals = bodies.removals
  region.interactions.resolve(region, i, j)
  if (bodies.removals !== removals) {
    markTouched(state, idI, stamp)
    markTouched(state, idJ, stamp)
    starMoved(pass, idI, idI, idJ)
    starMoved(pass, idJ, idI, idJ)
  }
}

const resolveSystem: System = {
  id: 'collisions.resolve',
  phase: 'afterDrift',
  order: 10,
  update(region: Region): void {
    const pairs = contactPairs(region)
    const state = stateOf(region)
    const pass: Pass = { region, state, deferred: deferredOf(region), stamp: ++state.stamp, size: region.period()?.size ?? 0 }
    const { deferred } = pass
    for (let k = 0; k <= pairs.length; k += 2) {
      const low = k < pairs.length ? pairs[k] : -1
      const high = k < pairs.length ? pairs[k + 1] : -1
      while (deferred.nextBefore(low, high)) {
        const a = deferred.nextLow
        const b = deferred.nextHigh
        deferred.pop()
        resolvePair(pass, a, b)
      }
      if (k < pairs.length) {
        resolvePair(pass, low, high)
      }
    }
  },
}

export const collisionsFeature: Feature = defineFeature({
  id: 'collisions',
  systems: [resolveSystem],
})

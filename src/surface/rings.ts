import { hash32 } from '../sim/rng'
import type { PlanetClass, PlanetSpec } from '../systems/types'

export interface RingSpec {
  inner: number
  outer: number
  tilt: number
  gapInner: number
  gapOuter: number
  seed: number
}

export const RING_NONE = 0
export const RING_BACK = 1
export const RING_FRONT = 2

const RING_CHANCE: Partial<Record<PlanetClass, number>> = {
  'gas-giant': 0.55,
  'ice-giant': 0.35,
  'hot-jupiter': 0,
  'sub-neptune': 0,
}
const RING_CHANCE_DEFAULT = 0.02
const RING_SALT = 0x52696e67
const GAP_HALF_WIDTH = 0.03

function unit(h: number): number {
  return (h >>> 0) / 4294967296
}

function planetHash(planet: PlanetSpec): number {
  let h = hash32(Math.round(planet.x * 1e6), Math.round(planet.massEarth * 1e4))
  for (let i = 0; i < planet.name.length; i++) {
    h = hash32(h, planet.name.charCodeAt(i))
  }
  return h >>> 0
}

export function ringSpecFor(planet: PlanetSpec, cls: PlanetClass): RingSpec | null {
  const h0 = planetHash(planet)
  const chance = RING_CHANCE[cls] ?? RING_CHANCE_DEFAULT
  if (unit(hash32(h0, RING_SALT)) >= chance) {
    return null
  }
  const inner = 1.25 + 0.25 * unit(hash32(h0, RING_SALT + 1))
  const outer = inner + 0.35 + 0.5 * unit(hash32(h0, RING_SALT + 2))
  const tilt = 0.7 + 0.5 * unit(hash32(h0, RING_SALT + 3))
  const gapCentre = inner + (outer - inner) * (0.35 + 0.3 * unit(hash32(h0, RING_SALT + 4)))
  return {
    inner,
    outer,
    tilt,
    gapInner: gapCentre - GAP_HALF_WIDTH,
    gapOuter: gapCentre + GAP_HALF_WIDTH,
    seed: h0,
  }
}

export function ringKeyOf(ring: RingSpec | null): string {
  return ring === null ? '-' : `${ring.seed}:${ring.inner.toFixed(3)}:${ring.outer.toFixed(3)}:${ring.tilt.toFixed(3)}:${ring.gapInner.toFixed(3)}`
}

export function ringOpacity(ring: RingSpec, rho: number): number {
  if (rho < ring.inner || rho > ring.outer) {
    return 0
  }
  if (rho > ring.gapInner && rho < ring.gapOuter) {
    return 0
  }
  const wave = 0.5 * Math.sin(rho * 37 + (ring.seed & 255)) + 0.25 * Math.sin(rho * 91 + (ring.seed >>> 8 & 255))
  const value = 0.75 + 0.25 * wave
  return value < 0 ? 0 : value > 1 ? 1 : value
}

export const RING_TABLE_SIZE = 256
const tables = new WeakMap<RingSpec, Float32Array>()

export function ringTable(ring: RingSpec): Float32Array {
  let table = tables.get(ring)
  if (table === undefined) {
    table = new Float32Array(RING_TABLE_SIZE)
    const span = ring.outer - ring.inner
    for (let k = 0; k < RING_TABLE_SIZE; k++) {
      table[k] = ringOpacity(ring, ring.inner + (span * k) / (RING_TABLE_SIZE - 1))
    }
    tables.set(ring, table)
  }
  return table
}

export function ringHit(ring: RingSpec, u: number, v: number): number {
  const cos = Math.cos(ring.tilt)
  const a = u
  const b = v / cos
  const rho = Math.hypot(a, b)
  if (ringOpacity(ring, rho) <= 0) {
    return RING_NONE
  }
  return b * Math.sin(ring.tilt) >= 0 ? RING_FRONT : RING_BACK
}

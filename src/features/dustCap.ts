import { ACCRETION, BLACK_HOLE, COSMOS, DUST_CAP, LIMITS } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { noteHoleFormed, noteRemnantStar } from './starLedger'
import { setFuel } from './stellarFuel'

export interface StarCollisionLog {
  youngAge: number
  oldAge: number
  speedRatio: number
  holeDistance: number
}

declare module '../engine/events' {
  interface EventMap {
    capGrew: { cap: number; previous: number }
    starCollision: { x: number; y: number; mass: number; ejecta: number; remnantKind: number; aId: number; bId: number; heavyId: number; remnantId: number } & StarCollisionLog
  }
}

export interface DustCapState {
  cap: number
  maxCap: number
  collisions: number
}

export interface EjectaResult {
  remnantMass: number
  emitted: number
  emittedMass: number
}

export interface JetAxis {
  angle: number
  spread: number
}

const REMNANT_EPSILON = 1e-9
const EJECTA_OFFSET = 1
const TWO_PI = 2 * Math.PI

function capState(region: Region): DustCapState {
  return region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 }))
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

export function dustCount(region: Region): number {
  const { bodies } = region
  let count = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Dust) {
      count++
    }
  }
  return count
}

export function dustCap(region: Region): number {
  return capState(region).cap
}

/* Bodies that may still be spawned. The box keeps COSMOS.bodyMargin free under the cap, since a crunch packs its gas into bursts that would otherwise fill it to the last body. */
export function bodyRoom(region: Region): number {
  return LIMITS.maxBodies - region.bodies.count - (region.cosmic !== null ? COSMOS.bodyMargin : 0)
}

export function headroom(region: Region): number {
  return Math.max(0, dustCap(region) - dustCount(region))
}

export function growCap(region: Region): void {
  const state = capState(region)
  const previous = state.cap
  const next = Math.min(state.maxCap, Math.ceil(previous * DUST_CAP.growth))
  if (next === previous) {
    return
  }
  state.cap = next
  region.events.emit('capGrew', { cap: next, previous })
}

export function noteStarCollision(region: Region): void {
  capState(region).collisions++
  growCap(region)
}

function addParticle(region: Region, x: number, y: number, vx: number, vy: number, mass: number): void {
  region.addBody({ kind: Kind.Dust, x, y, vx, vy, mass })
}

export function emitEjecta(
  region: Region,
  x: number,
  y: number,
  vx: number,
  vy: number,
  totalMass: number,
  speed: number,
  offset = EJECTA_OFFSET,
  axis?: JetAxis,
  exact = false,
): EjectaResult {
  let n = Math.min(headroom(region), Math.floor(totalMass / DUST_CAP.ejectaMinMass), bodyRoom(region))
  if (n % 2 === 1) {
    n -= 1
  }
  if (n <= 0) {
    return { remnantMass: Math.max(0, totalMass), emitted: 0, emittedMass: 0 }
  }
  const m = clamp(totalMass / n, DUST_CAP.ejectaMinMass, DUST_CAP.ejectaMaxMass)
  for (let k = 0; k < n / 2; k++) {
    const theta = axis === undefined ? TWO_PI * region.rng.next() : axis.angle + axis.spread * (2 * region.rng.next() - 1)
    const ux = Math.cos(theta)
    const uy = Math.sin(theta)
    const s = axis === undefined && !exact ? speed * (0.5 + 0.5 * region.rng.next()) : speed
    const ox = ux * offset
    const oy = uy * offset
    addParticle(region, x + ox, y + oy, vx + s * ux, vy + s * uy, m)
    addParticle(region, x - ox, y - oy, vx - s * ux, vy - s * uy, m)
  }
  return { remnantMass: Math.max(0, totalMass - n * m), emitted: n, emittedMass: n * m }
}

export function remnantKindFor(mass: number): Kind {
  if (mass >= BLACK_HOLE.formationMass) {
    return Kind.BlackHole
  }
  if (mass >= ACCRETION.starMass) {
    return Kind.Star
  }
  return Kind.Dust
}

export function spawnRemnant(
  region: Region,
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  kind: Kind = remnantKindFor(mass),
  fuel = 0,
): number | null {
  if (mass < REMNANT_EPSILON) {
    return null
  }
  const id = region.addBody({ kind, x, y, vx, vy, mass })
  if (kind === Kind.Star) {
    const { bodies } = region
    bodies.seed[bodies.indexOf(id)] = hash32(region.seed, id)
    setFuel(region, id, fuel)
    noteRemnantStar(region, mass, x, y)
  }
  if (kind === Kind.BlackHole) {
    noteHoleFormed(region, mass)
  }
  return id
}

function onBang(region: Region): void {
  const state = capState(region)
  state.cap = Math.min(LIMITS.maxDust, dustCount(region))
}

export const dustCapFeature: Feature = defineFeature({
  id: 'dustCap',
  init(region: Region): void {
    capState(region)
    region.events.on('bang', () => {
      onBang(region)
    })
  },
})

import { DISCS, STAR_GROWTH, TDE } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import { pairFrameOf } from './binaries'
import { wrapDelta } from '../sim/period'
import { accretedOmega, birthOmega, eddingtonRatio, mergerOmega, omegaNow, remnantOmega } from '../systems/spin'

export const SPIN_ID = 'stellarSpin'
export const HOLE_FEED_ID = 'holeFeed'
export const FEED_TAU = 2

/* Each hole's meal rate as an exponential moving average with time constant FEED_TAU, stored as the rate at the time of the last meal; lz is the signed angular momentum of the meals, so its sign is the sense of the disc. Keyed by hole id. */
export interface HoleFeed {
  rate: Record<number, number>
  at: Record<number, number>
  lz: Record<number, number>
}

export function spinOn(region: Region): boolean {
  return Object.hasOwn(region.featureState, HOLE_FEED_ID)
}

export function holeFeed(region: Region): HoleFeed {
  return region.state<HoleFeed>(HOLE_FEED_ID, () => ({ rate: {}, at: {}, lz: {} }))
}

function fadeOf(feed: HoleFeed, id: number, now: number): number {
  const at = feed.at[id]
  return at === undefined ? 0 : Math.exp(-(now - at) / FEED_TAU)
}

export function decayedFeed(feed: HoleFeed, id: number, now: number): number {
  return (feed.rate[id] ?? 0) * fadeOf(feed, id, now)
}

export function holeSense(feed: HoleFeed, id: number): number {
  return (feed.lz[id] ?? 0) < 0 ? -1 : 1
}

export function holeEddington(region: Region, index: number): number {
  if (!spinOn(region)) {
    return 0
  }
  const { bodies } = region
  return eddingtonRatio(decayedFeed(holeFeed(region), bodies.id[index], region.time), bodies.mass[index])
}

function offset(region: Region, from: number, to: number): [number, number] {
  const { bodies } = region
  const size = region.period()?.size ?? 0
  const dx = bodies.x[to] - bodies.x[from]
  const dy = bodies.y[to] - bodies.y[from]
  return size > 0 ? [wrapDelta(dx, size), wrapDelta(dy, size)] : [dx, dy]
}

/* How coherently the gas around a body rotates about it: |sum m r v_t| / sum m r |v| over the gas within DISCS.starRadius, in the body's frame. Returns [coherence, sense]; with no gas in reach, [0.5, 1]. */
export function gasCoherence(region: Region, index: number): [number, number] {
  const { bodies } = region
  const reach2 = DISCS.starRadius * DISCS.starRadius
  let lz = 0
  let scale = 0
  for (let j = 0; j < bodies.count; j++) {
    if (j === index || bodies.kind[j] !== Kind.Dust) {
      continue
    }
    const [dx, dy] = offset(region, index, j)
    const r2 = dx * dx + dy * dy
    if (r2 > reach2 || r2 === 0) {
      continue
    }
    const m = bodies.mass[j]
    const ux = bodies.vx[j] - bodies.vx[index]
    const uy = bodies.vy[j] - bodies.vy[index]
    lz += m * (dx * uy - dy * ux)
    scale += m * Math.sqrt(r2) * Math.hypot(ux, uy)
  }
  if (!(scale > 0)) {
    return [0.5, 1]
  }
  return [Math.min(1, Math.abs(lz) / scale), lz < 0 ? -1 : 1]
}

function setRotation(region: Region, index: number, omega: number): void {
  region.bodies.rot[index] = omega
  region.bodies.rotAge[index] = region.bodies.age[index]
}

/* A pair body is born with its pair record already attached (binaries listens first), so its rotation follows the primary's own mass, the one the map draws it with. */
function onBorn(region: Region, id: number): void {
  const index = region.bodies.indexOf(id)
  if (!spinOn(region) || index < 0) {
    return
  }
  const pair = pairFrameOf(region, id)
  const mass = pair === undefined ? region.bodies.mass[index] : Math.max(pair.mA, pair.mB)
  const [u, sense] = gasCoherence(region, index)
  setRotation(region, index, birthOmega(mass, u, sense))
}

function onCollision(region: Region, remnantId: number): void {
  const { bodies } = region
  const index = remnantId < 0 ? -1 : bodies.indexOf(remnantId)
  if (!spinOn(region) || index < 0 || bodies.kind[index] === Kind.BlackHole) {
    return
  }
  const [, sense] = gasCoherence(region, index)
  const merged = mergerOmega(bodies.mass[index], sense)
  setRotation(region, index, bodies.kind[index] === Kind.Star ? merged : remnantOmega(bodies.kind[index], bodies.mass[index], merged))
}

/* The rotation of a dying star of the given mass held at index (a pair body holds both stars and one rotation). */
export function progenitorOmega(region: Region, index: number, mass: number): number {
  const { bodies } = region
  return omegaNow(Kind.Star, mass, bodies.age[index], bodies.rot[index], bodies.rotAge[index])
}

export function seedRemnantSpin(region: Region, remnantId: number, progenitor: number): void {
  const index = region.bodies.indexOf(remnantId)
  if (!spinOn(region) || index < 0 || region.bodies.kind[index] === Kind.BlackHole) {
    return
  }
  setRotation(region, index, remnantOmega(region.bodies.kind[index], region.bodies.mass[index], progenitor))
}

function lightsDisc(region: Region, hole: number, victim: number): boolean {
  const kind = region.bodies.kind[victim]
  if (kind === Kind.Dust || kind === Kind.Planet || kind === Kind.Comet) {
    return true
  }
  return kind === Kind.Star && region.bodies.mass[hole] < TDE.hillsMass
}

function noteHoleMeal(region: Region, hole: number, victim: number): void {
  const { bodies } = region
  const feed = holeFeed(region)
  const id = bodies.id[hole]
  const now = region.time
  const fade = fadeOf(feed, id, now)
  if (bodies.kind[victim] === Kind.BlackHole) {
    const lost = bodies.id[victim]
    const lostFade = fadeOf(feed, lost, now)
    feed.rate[id] = (feed.rate[id] ?? 0) * fade + (feed.rate[lost] ?? 0) * lostFade
    feed.lz[id] = (feed.lz[id] ?? 0) * fade + (feed.lz[lost] ?? 0) * lostFade
    feed.at[id] = now
    delete feed.rate[lost]
    delete feed.at[lost]
    delete feed.lz[lost]
    return
  }
  if (!lightsDisc(region, hole, victim)) {
    return
  }
  const meal = bodies.mass[victim]
  const [dx, dy] = offset(region, hole, victim)
  const lz = dx * (bodies.vy[victim] - bodies.vy[hole]) - dy * (bodies.vx[victim] - bodies.vx[hole])
  feed.rate[id] = (feed.rate[id] ?? 0) * fade + meal / FEED_TAU
  feed.lz[id] = (feed.lz[id] ?? 0) * fade + (lz < 0 ? -meal : meal)
  feed.at[id] = now
}

/* Called by accretion's absorb before mergeInto. A hole's meal feeds its disc. A star past its protostar window, a white dwarf or a neutron star spins up by the meal; a protostar is still disc-locked. */
export function noteMeal(region: Region, keep: number, victim: number): void {
  if (!spinOn(region)) {
    return
  }
  const { bodies } = region
  const kind = bodies.kind[keep]
  if (kind === Kind.BlackHole) {
    noteHoleMeal(region, keep, victim)
    return
  }
  const meal = bodies.mass[victim]
  const compact = kind === Kind.WhiteDwarf || kind === Kind.NeutronStar
  const grown = kind === Kind.Star && bodies.age[keep] > STAR_GROWTH.protostarAge
  if (!(meal > 0) || (!compact && !grown)) {
    return
  }
  const now = omegaNow(kind, bodies.mass[keep], bodies.age[keep], bodies.rot[keep], bodies.rotAge[keep])
  setRotation(region, keep, accretedOmega(kind, bodies.mass[keep], now, meal))
}

/* Stellar rotation and hole feeding (LB-77). Nothing in the sim reads rot, rotAge or holeFeed, so the body state is the same with this feature on or off; with holeFeed absent, every hook returns at once. */
export const stellarSpinFeature: Feature = defineFeature({
  id: SPIN_ID,
  init(region: Region): void {
    holeFeed(region)
    region.events.on('starBorn', (event) => {
      onBorn(region, event.id)
    })
    region.events.on('starCollision', (event) => {
      onCollision(region, event.remnantId)
    })
  },
})

import { BLACK_HOLE, DUST_CAP, LIMITS, SMBH } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, radiusFor } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { emitEjecta, headroom } from './dustCap'
import { noteOutflow } from './starLedger'
import type { VentLedger, VentStall } from './smbh'

declare module '../engine/events' {
  interface EventMap {
    blackHoleJet: { id: number; x: number; y: number; angle: number; mass: number }
  }
}

export interface JetState {
  owed: Record<number, number>
}

export const SMBH_FEATURE_ID = 'smbh'

export interface CapState extends VentLedger {
  targets: Record<number, number>
  central: Record<number, boolean>
}

const TWO_PI = 2 * Math.PI
const UINT32_RANGE = 4294967296
const MIN_JET_MASS = 2 * DUST_CAP.ejectaMinMass
const VENT_EPSILON = 1e-9

export function jetState(region: Region): JetState {
  return region.state<JetState>('blackHoleJets', () => ({ owed: {} }))
}

export function capActive(region: Region): boolean {
  return Object.hasOwn(region.featureState, SMBH_FEATURE_ID)
}

export function capState(region: Region): CapState {
  return region.state<CapState>(SMBH_FEATURE_ID, () => ({ ventedToVoid: 0, stalls: [], targets: {}, central: {} }))
}

export function capTargetOf(region: Region, id: number): number {
  return capState(region).targets[id] ?? SMBH.floorMass
}

function owedShare(region: Region, keepId: number, keepKind: number, mass: number): number {
  const retained = (1 - BLACK_HOLE.retain) * mass
  if (keepKind !== Kind.BlackHole || !capActive(region)) {
    return retained
  }
  const { bodies } = region
  return bodies.mass[bodies.indexOf(keepId)] >= capTargetOf(region, keepId) ? mass : retained
}

export function noteBodyAbsorbed(region: Region, keepId: number, keepKind: number, victimId: number, victimKind: number, mass: number): void {
  const { owed } = jetState(region)
  if (victimKind === Kind.BlackHole) {
    const inherited = owed[victimId] ?? 0
    delete owed[victimId]
    if (keepKind === Kind.BlackHole && inherited > 0) {
      owed[keepId] = (owed[keepId] ?? 0) + inherited
    }
    return
  }
  const amount = owedShare(region, keepId, keepKind, mass)
  if (keepKind === Kind.BlackHole && amount > 0) {
    owed[keepId] = (owed[keepId] ?? 0) + amount
  }
}

function emitJet(region: Region, id: number): void {
  const { bodies } = region
  const state = jetState(region)
  const pending = state.owed[id]
  const hole = bodies.indexOf(id)
  const holeMass = bodies.mass[hole]
  const x = bodies.x[hole]
  const y = bodies.y[hole]
  const vx = bodies.vx[hole]
  const vy = bodies.vy[hole]
  const launchRadius = Math.max(3 * bodies.radius[hole], 2 * region.config.softening)
  const speed = BLACK_HOLE.jetSpeedFactor * Math.sqrt((2 * region.config.G * holeMass) / launchRadius)
  const angle = TWO_PI * (hash32(region.seed, id) / UINT32_RANGE) + BLACK_HOLE.jetPrecess * region.epochTime()
  const result = emitEjecta(region, x, y, vx, vy, pending, speed, launchRadius, { angle, spread: BLACK_HOLE.jetSpread })
  if (result.emitted === 0) {
    return
  }
  bodies.mass[hole] -= result.emittedMass
  bodies.radius[hole] = radiusFor(Kind.BlackHole, bodies.mass[hole])
  region.markAccelDirty()
  const remaining = pending - result.emittedMass
  if (remaining > 0) {
    state.owed[id] = remaining
  } else {
    delete state.owed[id]
  }
  noteOutflow(region, result.emitted, result.emittedMass)
  region.events.emit('blackHoleJet', { id, x, y, angle, mass: result.emittedMass })
}

export const blackHoleJetSystem: System = {
  id: 'blackHoleJets.emit',
  phase: 'post',
  order: 30,
  get rateHz(): number {
    return BLACK_HOLE.jetRateHz
  },
  update(region: Region): void {
    const { owed } = jetState(region)
    const { bodies } = region
    for (const key of Object.keys(owed)) {
      const id = Number(key)
      const hole = bodies.indexOf(id)
      if (hole < 0 || bodies.kind[hole] !== Kind.BlackHole) {
        delete owed[id]
        continue
      }
      if (owed[id] < MIN_JET_MASS || headroom(region) <= 0) {
        continue
      }
      emitJet(region, id)
    }
  },
}

function jetsBlocked(region: Region): boolean {
  return headroom(region) <= 0 || region.bodies.count >= LIMITS.maxBodies
}

function ventExcess(region: Region, id: number): void {
  const { bodies } = region
  const { owed } = jetState(region)
  const hole = bodies.indexOf(id)
  const pending = owed[id] ?? 0
  const excess = Math.min(pending, bodies.mass[hole] - capTargetOf(region, id))
  if (!(excess > 0)) {
    return
  }
  bodies.mass[hole] -= excess
  bodies.radius[hole] = radiusFor(Kind.BlackHole, bodies.mass[hole])
  region.markAccelDirty()
  const remaining = pending - excess
  if (remaining > 0) {
    owed[id] = remaining
  } else {
    delete owed[id]
  }
  capState(region).ventedToVoid += excess
}

export const ventSystem: System = {
  id: 'blackHoleJets.vent',
  phase: 'post',
  order: 35,
  update(region: Region): void {
    if (!capActive(region)) {
      return
    }
    const cap = capState(region)
    const { owed } = jetState(region)
    const { bodies } = region
    const keys = Object.keys(owed)
    const blocked = keys.length > 0 && jetsBlocked(region)
    const stalls: VentStall[] = []
    if (blocked) {
      for (const key of keys) {
        const holeId = Number(key)
        const hole = bodies.indexOf(holeId)
        if (hole < 0 || bodies.kind[hole] !== Kind.BlackHole) {
          continue
        }
        const excess = bodies.mass[hole] - capTargetOf(region, holeId)
        if (excess <= 0) {
          continue
        }
        const prior = cap.stalls.find((stall) => stall.holeId === holeId)
        stalls.push({ holeId, excess, since: prior?.since ?? region.time })
      }
    }
    const waiting: VentStall[] = []
    for (const stall of stalls) {
      if (region.time - stall.since < SMBH.ventDelay - VENT_EPSILON) {
        waiting.push(stall)
      } else {
        ventExcess(region, stall.holeId)
      }
    }
    cap.stalls = waiting
  },
}

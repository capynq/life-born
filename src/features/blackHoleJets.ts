import { BLACK_HOLE, DUST_CAP } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, radiusFor } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { emitEjecta, headroom } from './dustCap'
import { noteOutflow } from './starLedger'

declare module '../engine/events' {
  interface EventMap {
    blackHoleJet: { id: number; x: number; y: number; angle: number; mass: number }
  }
}

export interface JetState {
  owed: Record<number, number>
}

const TWO_PI = 2 * Math.PI
const UINT32_RANGE = 4294967296
const MIN_JET_MASS = 2 * DUST_CAP.ejectaMinMass

export function jetState(region: Region): JetState {
  return region.state<JetState>('blackHoleJets', () => ({ owed: {} }))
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
  const amount = (1 - BLACK_HOLE.retain) * mass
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

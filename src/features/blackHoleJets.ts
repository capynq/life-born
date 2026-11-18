import { BLACK_HOLE, DUST_CAP, SMBH } from '../config'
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

export const SMBH_FEATURE_ID = 'smbh'

export const VICTIM_CLASSES = ['star', 'dust', 'darkMatter', 'compact', 'other'] as const
export type VictimClass = (typeof VICTIM_CLASSES)[number]
export type Source = VictimClass | 'holeMerge' | 'stellarHole' | 'census'
export type EaterClass = 'centralBelow' | 'centralAtCap' | 'nonCentral' | 'stellar'

export interface Tally {
  count: number
  mass: number
}

export interface CapState {
  ventedToVoid: number
  targets: Record<number, number>
  central: Record<number, boolean>
  hosts: Record<number, number>
  merged: Record<number, number>
  mergedMass: number
  ventedFrom: Record<number, number>
  centralLog: [number, number][]
  ventBy: Record<Source, number>
  eatenBy: Record<EaterClass, Tally>
  refusedBy: Record<VictimClass, Tally>
  refusedIds: Set<number>
  excessMax: number
}

function emptyTally(): Tally {
  return { count: 0, mass: 0 }
}

function freshCapState(): CapState {
  return {
    ventedToVoid: 0,
    targets: {},
    central: {},
    hosts: {},
    merged: {},
    mergedMass: 0,
    ventedFrom: {},
    centralLog: [],
    ventBy: { star: 0, dust: 0, darkMatter: 0, compact: 0, other: 0, holeMerge: 0, stellarHole: 0, census: 0 },
    eatenBy: { centralBelow: emptyTally(), centralAtCap: emptyTally(), nonCentral: emptyTally(), stellar: emptyTally() },
    refusedBy: { star: emptyTally(), dust: emptyTally(), darkMatter: emptyTally(), compact: emptyTally(), other: emptyTally() },
    refusedIds: new Set<number>(),
    excessMax: 0,
  }
}

const TWO_PI = 2 * Math.PI
const UINT32_RANGE = 4294967296
const MIN_JET_MASS = 2 * DUST_CAP.ejectaMinMass
export const VENT_EPSILON = 1e-9

export function jetState(region: Region): JetState {
  return region.state<JetState>('blackHoleJets', () => ({ owed: {} }))
}

export function capActive(region: Region): boolean {
  return Object.hasOwn(region.featureState, SMBH_FEATURE_ID)
}

export function capState(region: Region): CapState {
  return region.state<CapState>(SMBH_FEATURE_ID, freshCapState)
}

export function isCapped(region: Region, id: number): boolean {
  return capState(region).central[id] === true
}

export function capTargetOf(region: Region, id: number): number {
  return capState(region).targets[id] ?? SMBH.floorMass
}

export function mergedOf(region: Region, id: number): number {
  return capState(region).merged[id] ?? 0
}

export function fedOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)] - mergedOf(region, id)
}

export function retainedOf(region: Region, id: number): number {
  return fedOf(region, id) - (jetState(region).owed[id] ?? 0)
}

export function atCapOf(region: Region, id: number): boolean {
  return isCapped(region, id) && retainedOf(region, id) >= capTargetOf(region, id) - VENT_EPSILON
}

export function grossOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)] + (capState(region).ventedFrom[id] ?? 0)
}

export function noteMergedHole(region: Region, keepId: number, victimId: number, mass: number): void {
  const state = capState(region)
  state.merged[keepId] = mergedOf(region, keepId) + mass
  state.mergedMass += mass
  delete state.merged[victimId]
  state.ventedFrom[keepId] = (state.ventedFrom[keepId] ?? 0) + (state.ventedFrom[victimId] ?? 0)
  delete state.ventedFrom[victimId]
}

function owedShare(region: Region, keepId: number, keepKind: number, mass: number): number {
  const jetted = (1 - BLACK_HOLE.retain) * mass
  if (keepKind !== Kind.BlackHole || !capActive(region)) {
    return jetted
  }
  return atCapOf(region, keepId) ? 0 : jetted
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

function victimClassOf(kind: number): VictimClass {
  if (kind === Kind.Star) {
    return 'star'
  }
  if (kind === Kind.Dust) {
    return 'dust'
  }
  if (kind === Kind.DarkMatter) {
    return 'darkMatter'
  }
  if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
    return 'compact'
  }
  return 'other'
}

export function sourceOf(region: Region, victim: number): Source {
  const { bodies } = region
  if (bodies.kind[victim] !== Kind.BlackHole) {
    return victimClassOf(bodies.kind[victim])
  }
  return capState(region).central[bodies.id[victim]] === undefined ? 'stellarHole' : 'holeMerge'
}

export function eaterOf(region: Region, keep: number): EaterClass {
  const { bodies } = region
  const id = bodies.id[keep]
  const flag = capState(region).central[id]
  if (flag === undefined) {
    return 'stellar'
  }
  if (flag !== true) {
    return 'nonCentral'
  }
  return atCapOf(region, id) ? 'centralAtCap' : 'centralBelow'
}

export function noteEaten(region: Region, keep: number, mass: number): void {
  const tally = capState(region).eatenBy[eaterOf(region, keep)]
  tally.count++
  tally.mass += mass
}

export function refusesMeal(region: Region, keep: number, victim: number): boolean {
  if (SMBH.fullRule !== 'decline' || !capActive(region)) {
    return false
  }
  const { bodies } = region
  if (bodies.kind[keep] !== Kind.BlackHole || bodies.kind[victim] === Kind.BlackHole) {
    return false
  }
  const keepId = bodies.id[keep]
  const state = capState(region)
  if (state.central[keepId] !== true || !atCapOf(region, keepId)) {
    return false
  }
  const tally = state.refusedBy[victimClassOf(bodies.kind[victim])]
  tally.count++
  tally.mass += bodies.mass[victim]
  state.refusedIds.add(bodies.id[victim])
  return true
}

export function ventSurplus(region: Region, id: number, source: Source, meal: number): void {
  if (!capActive(region)) {
    return
  }
  const { bodies } = region
  const hole = bodies.indexOf(id)
  if (hole < 0 || bodies.kind[hole] !== Kind.BlackHole) {
    return
  }
  if (!isCapped(region, id)) {
    return
  }
  const state = capState(region)
  if (SMBH.fullRule === 'decline') {
    state.excessMax = Math.max(state.excessMax, retainedOf(region, id) - capTargetOf(region, id))
    return
  }
  if (source === 'holeMerge' || source === 'stellarHole') {
    return
  }
  const kept = mergedOf(region, id) + (jetState(region).owed[id] ?? 0) + capTargetOf(region, id)
  const surplus = bodies.mass[hole] - kept
  if (!(surplus > VENT_EPSILON)) {
    return
  }
  bodies.mass[hole] = kept
  bodies.radius[hole] = radiusFor(Kind.BlackHole, kept)
  region.markAccelDirty()
  state.ventedToVoid += surplus
  state.ventedFrom[id] = (state.ventedFrom[id] ?? 0) + surplus
  const fromMeal = Math.min(surplus, meal)
  state.ventBy[source] += fromMeal
  state.ventBy.census += surplus - fromMeal
}

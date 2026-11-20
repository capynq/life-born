import { BLACK_HOLE, COSMIC, DISCS, DUST_CAP, INFLOW, LIMITS, SMBH } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, radiusFor } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { hash32 } from '../sim/rng'
import { emitEjecta, headroom } from './dustCap'
import { noteOutflow } from './starLedger'

declare module '../engine/events' {
  interface EventMap {
    blackHoleJet: { id: number; x: number; y: number; angle: number; mass: number }
    quasarWind: { holeId: number; mass: number; meals: number; x: number; y: number; time: number }
  }
}

export interface JetState {
  owed: Record<number, number>
}

export interface HotHalo {
  held: Record<number, number>
  due: Record<number, number>
  window: Record<number, Tally>
  blown: number
  rained: number
  parcels: number
}

export const SMBH_FEATURE_ID = 'smbh'
export const QUASAR_ID = 'quasarFeedback'
const HOT_ID = 'quasarHotHalo'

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

/* In the expanding box every hole the census has placed is capped: a non-central hole at the floor, so births and non-central meals count against the cap, and a merged hole's mass is no longer exempt. */
function capsAll(region: Region): boolean {
  return region.cosmic !== null
}

export function isCapped(region: Region, id: number): boolean {
  const flag = capState(region).central[id]
  return flag === true || (flag === false && capsAll(region))
}

export function capTargetOf(region: Region, id: number): number {
  return capState(region).targets[id] ?? SMBH.floorMass
}

export function mergedOf(region: Region, id: number): number {
  return capState(region).merged[id] ?? 0
}

function exemptOf(region: Region, id: number): number {
  return capsAll(region) ? 0 : mergedOf(region, id)
}

export function fedOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)] - exemptOf(region, id)
}

export function retainedOf(region: Region, id: number): number {
  return fedOf(region, id) - (jetState(region).owed[id] ?? 0)
}

export function atCapOf(region: Region, id: number): boolean {
  return isCapped(region, id) && retainedOf(region, id) >= capTargetOf(region, id) - VENT_EPSILON
}

export function feedbackOn(region: Region): boolean {
  return region.featureState[QUASAR_ID] === true || SMBH.fullRule === 'feedback'
}

export function hotHalo(region: Region): HotHalo {
  return region.state<HotHalo>(HOT_ID, () => ({ held: {}, due: {}, window: {}, blown: 0, rained: 0, parcels: 0 }))
}

export function hotHeld(region: Region): number {
  if (!Object.hasOwn(region.featureState, HOT_ID)) {
    return 0
  }
  return Object.values(hotHalo(region).held).reduce((sum, mass) => sum + mass, 0)
}

export function grossOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)] + (capState(region).ventedFrom[id] ?? 0)
}

function moveHot(hot: HotHalo, keepId: number, lostId: number): void {
  if (hot.held[lostId] !== undefined) {
    hot.held[keepId] = (hot.held[keepId] ?? 0) + hot.held[lostId]
    hot.due[keepId] = (hot.due[keepId] ?? 0) + (hot.due[lostId] ?? 0)
  }
  const lost = hot.window[lostId]
  if (lost !== undefined) {
    const kept = (hot.window[keepId] ??= emptyTally())
    kept.count += lost.count
    kept.mass += lost.mass
  }
  delete hot.held[lostId]
  delete hot.due[lostId]
  delete hot.window[lostId]
}

export function noteMergedHole(region: Region, keepId: number, victimId: number, mass: number): void {
  const state = capState(region)
  state.merged[keepId] = mergedOf(region, keepId) + mass
  state.mergedMass += mass
  delete state.merged[victimId]
  state.ventedFrom[keepId] = (state.ventedFrom[keepId] ?? 0) + (state.ventedFrom[victimId] ?? 0)
  delete state.ventedFrom[victimId]
  if (feedbackOn(region)) {
    moveHot(hotHalo(region), keepId, victimId)
  }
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
  const feedback = feedbackOn(region)
  if (!feedback && SMBH.fullRule === 'decline') {
    state.excessMax = Math.max(state.excessMax, retainedOf(region, id) - capTargetOf(region, id))
    return
  }
  if ((source === 'holeMerge' || source === 'stellarHole') && !capsAll(region)) {
    return
  }
  const kept = exemptOf(region, id) + (jetState(region).owed[id] ?? 0) + capTargetOf(region, id)
  const surplus = bodies.mass[hole] - kept
  if (!(surplus > VENT_EPSILON)) {
    return
  }
  bodies.mass[hole] = kept
  bodies.radius[hole] = radiusFor(Kind.BlackHole, kept)
  region.markAccelDirty()
  if (feedback) {
    holdHot(region, id, surplus)
  } else {
    state.ventedToVoid += surplus
  }
  state.ventedFrom[id] = (state.ventedFrom[id] ?? 0) + surplus
  const fromMeal = Math.min(surplus, meal)
  state.ventBy[source] += fromMeal
  state.ventBy.census += surplus - fromMeal
}

function holdHot(region: Region, id: number, mass: number): void {
  const hot = hotHalo(region)
  hot.held[id] = (hot.held[id] ?? 0) + mass
  hot.blown += mass
  const tally = (hot.window[id] ??= emptyTally())
  tally.count++
  tally.mass += mass
}

function enclosedMass(region: Region, hole: number, reach: number): number {
  const { bodies } = region
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  const size = region.period()?.size ?? 0
  let total = 0
  for (let j = 0; j < bodies.count; j++) {
    const dx = size > 0 ? wrapDelta(bodies.x[j] - hx, size) : bodies.x[j] - hx
    const dy = size > 0 ? wrapDelta(bodies.y[j] - hy, size) : bodies.y[j] - hy
    if (dx * dx + dy * dy <= reach * reach) {
      total += bodies.mass[j]
    }
  }
  return total
}

export function hostSense(region: Region, hole: number): number {
  const { bodies } = region
  const reach = 0.5 * SMBH.rainDistance
  const reach2 = reach * reach
  const size = region.period()?.size ?? 0
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  let m = 0
  let sx = 0
  let sy = 0
  let px = 0
  let py = 0
  let lz = 0
  for (let j = 0; j < bodies.count; j++) {
    const kind = bodies.kind[j]
    if (kind !== Kind.Dust && kind !== Kind.Star) {
      continue
    }
    const dx = size > 0 ? wrapDelta(bodies.x[j] - hx, size) : bodies.x[j] - hx
    const dy = size > 0 ? wrapDelta(bodies.y[j] - hy, size) : bodies.y[j] - hy
    if (dx * dx + dy * dy > reach2) {
      continue
    }
    const mj = bodies.mass[j]
    m += mj
    sx += mj * dx
    sy += mj * dy
    px += mj * bodies.vx[j]
    py += mj * bodies.vy[j]
    lz += mj * (dx * bodies.vy[j] - dy * bodies.vx[j])
  }
  if (!(m > 0)) {
    return 1
  }
  return lz - (sx * py - sy * px) / m >= 0 ? 1 : -1
}

function rainAround(region: Region, hole: number, parcels: number): void {
  const { bodies } = region
  const reach = SMBH.rainDistance
  const circular = Math.sqrt((region.config.G * enclosedMass(region, hole, reach)) / reach)
  const inward = INFLOW.boundFactor * circular
  const sense = region.cosmic === null ? 1 : DISCS.hostRain ? hostSense(region, hole) : region.rng.next() < 0.5 ? -1 : 1
  const swirl = sense * INFLOW.spinFactor * circular
  const hx = bodies.x[hole]
  const hy = bodies.y[hole]
  const hvx = bodies.vx[hole]
  const hvy = bodies.vy[hole]
  const stream = TWO_PI * region.rng.next()
  for (let k = 0; k < parcels; k++) {
    const angle = stream + SMBH.rainSpread * region.rng.gaussian()
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    region.addBody({ kind: Kind.Dust, x: hx + reach * c, y: hy + reach * s, vx: hvx - c * inward - s * swirl, vy: hvy - s * inward + c * swirl, mass: COSMIC.gasMass })
  }
}

function withholdInflow(region: Region, parcels: number): void {
  const inflow = region.featureState.inflow as { accumulator: number } | undefined
  if (inflow !== undefined) {
    inflow.accumulator -= parcels
  }
}

function heaviestHole(region: Region): number {
  const { bodies } = region
  let best = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && (best < 0 || bodies.mass[i] > bodies.mass[best])) {
      best = i
    }
  }
  return best
}

/* a full hole's surplus joins its galaxy's hot halo, gas too hot to draw as grains; it cools back as streams that fall in from rainDistance, and each returned parcel replaces one inflow parcel */
export function quasarCensus(region: Region, dt: number): void {
  const { bodies } = region
  const hot = hotHalo(region)
  for (const key of Object.keys(hot.window)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    const tally = hot.window[id]
    if (hole >= 0) {
      region.events.emit('quasarWind', { holeId: id, mass: tally.mass, meals: tally.count, x: bodies.x[hole], y: bodies.y[hole], time: region.time })
    }
    delete hot.window[id]
  }
  for (const key of Object.keys(hot.held)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    if (hole >= 0 && bodies.kind[hole] === Kind.BlackHole) {
      continue
    }
    const heir = heaviestHole(region)
    if (heir >= 0) {
      moveHot(hot, bodies.id[heir], id)
    }
  }
  const fade = 1 - Math.exp(-dt / SMBH.rainTime)
  let room = Math.min(headroom(region), LIMITS.maxBodies - bodies.count)
  for (const key of Object.keys(hot.held)) {
    const id = Number(key)
    const hole = bodies.indexOf(id)
    if (hole < 0) {
      continue
    }
    const held = hot.held[id]
    const due = Math.min(held, (hot.due[id] ?? 0) + held * fade)
    const parcels = Math.max(0, Math.min(Math.floor(due / COSMIC.gasMass), room))
    const mass = parcels * COSMIC.gasMass
    hot.due[id] = due - mass
    if (held <= VENT_EPSILON) {
      delete hot.held[id]
      delete hot.due[id]
      continue
    }
    if (parcels === 0) {
      continue
    }
    rainAround(region, hole, parcels)
    room -= parcels
    hot.held[id] = held - mass
    hot.rained += mass
    hot.parcels += parcels
    withholdInflow(region, parcels)
  }
}

import { SMBH } from '../../config'
import type { Region } from '../../engine/region'

declare module '../../engine/events' {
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

export const TWO_PI = 2 * Math.PI

export const VENT_EPSILON = 1e-9

export const JET_STATE_ID = 'blackHoleJets'

export function jetState(region: Region): JetState {
  return region.state<JetState>(JET_STATE_ID, () => ({ owed: {} }))
}

export function capActive(region: Region): boolean {
  return Object.hasOwn(region.featureState, SMBH_FEATURE_ID)
}

export function capState(region: Region): CapState {
  return region.state<CapState>(SMBH_FEATURE_ID, freshCapState)
}

/* In the expanding box every hole the census has placed is capped: a non-central hole at the floor, so births and non-central meals count against the cap, and a merged hole's mass is no longer exempt. */
export function capsAll(region: Region): boolean {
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

export function exemptOf(region: Region, id: number): number {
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

export function moveHot(hot: HotHalo, keepId: number, lostId: number): void {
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

export function holdHot(region: Region, id: number, mass: number): void {
  const hot = hotHalo(region)
  hot.held[id] = (hot.held[id] ?? 0) + mass
  hot.blown += mass
  const tally = (hot.window[id] ??= emptyTally())
  tally.count++
  tally.mass += mass
}

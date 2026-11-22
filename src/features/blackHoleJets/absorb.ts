import { BLACK_HOLE, SMBH } from '../../config'
import type { Region } from '../../engine/region'
import { Kind, radiusFor } from '../../sim/bodies'
import {
  atCapOf,
  capActive,
  capState,
  capsAll,
  capTargetOf,
  exemptOf,
  feedbackOn,
  holdHot,
  hotHalo,
  isCapped,
  jetState,
  mergedOf,
  moveHot,
  retainedOf,
  VENT_EPSILON,
  type EaterClass,
  type Source,
  type VictimClass,
} from './state'
import { hotHold, hotMove } from '../metals'

export function noteMergedHole(region: Region, keepId: number, victimId: number, mass: number): void {
  const state = capState(region)
  state.merged[keepId] = mergedOf(region, keepId) + mass
  state.mergedMass += mass
  delete state.merged[victimId]
  state.ventedFrom[keepId] = (state.ventedFrom[keepId] ?? 0) + (state.ventedFrom[victimId] ?? 0)
  delete state.ventedFrom[victimId]
  if (feedbackOn(region)) {
    moveHot(hotHalo(region), keepId, victimId)
    hotMove(region, keepId, victimId)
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
  hotHold(region, hole, id, surplus, !feedback)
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

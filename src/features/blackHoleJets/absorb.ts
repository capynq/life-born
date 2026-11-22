import { BLACK_HOLE } from '../../config'
import type { Region } from '../../engine/region'
import { Kind, radiusFor } from '../../sim/bodies'
import {
  atCapOf,
  capActive,
  capState,
  capsAll,
  capTargetOf,
  exemptOf,
  holdHot,
  hotHalo,
  isCapped,
  jetState,
  mergedOf,
  moveHot,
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
  moveHot(hotHalo(region), keepId, victimId)
  hotMove(region, keepId, victimId)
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
  if ((source === 'holeMerge' || source === 'stellarHole') && !capsAll(region)) {
    return
  }
  const kept = exemptOf(region, id) + (jetState(region).owed[id] ?? 0) + capTargetOf(region, id)
  const surplus = bodies.mass[hole] - kept
  if (!(surplus > VENT_EPSILON)) {
    return
  }
  hotHold(region, hole, id, surplus)
  bodies.mass[hole] = kept
  bodies.radius[hole] = radiusFor(Kind.BlackHole, kept)
  region.markAccelDirty()
  holdHot(region, id, surplus)
  state.ventedFrom[id] = (state.ventedFrom[id] ?? 0) + surplus
  const fromMeal = Math.min(surplus, meal)
  state.ventBy[source] += fromMeal
  state.ventBy.census += surplus - fromMeal
}

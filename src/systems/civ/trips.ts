import { hash32 } from '../../sim/rng'
import { STAGE, TP } from './config'
import { PATTERN } from './patterns'
import type { Civ } from './types'
import { TRIPS } from './trips.constants'

/* The pure rules of in-system trips (LB-133 sysTrips): read-only functions of a civ's row, never writing the model. */

const UNIT = 4294967296

/* The craft in flight at once on each hop and shuttle lane: the stage's busy count times the pattern's multiplier. 0 before the space age, after the end, and in a dark age or a fall. */
export function busyOf(civ: Civ): number {
  const base = TRIPS.busyByStage[civ.stage] ?? 0
  if (base === 0 || civ.stage === STAGE.ended) {
    return 0
  }
  return base * (civ.pattern < 0 ? 1 : (TRIPS.patternMul[civ.pattern] ?? 1))
}

/* How many worlds a people's hops reach by stage: the seat's nearest worlds from the space age, every lane once starfaring or inward. */
export function worldReach(civ: Civ): number {
  return civ.stage === STAGE.spacefaring ? TRIPS.nearWorlds : TRIPS.maxWorlds
}

function brinkOpen(civ: Civ): boolean {
  const state = civ.tpState[TP.brink]
  return state === 1 || state === 2
}

/* The year a brink ask was opened while it is still unanswered, else Infinity. */
export function brinkYear(civ: Civ): number {
  return brinkOpen(civ) ? civ.tpOpen[TP.brink] : Infinity
}

/* The year the craft of this civ were called home: the start of a dark age, a fall or a civil war that is running, or the opening of a brink ask that is unanswered; Infinity when neither. */
export function recallYear(civ: Civ): number {
  const p = civ.pattern
  const grounded = p === PATTERN.darkAge || p === PATTERN.homeDark || p === PATTERN.civilWar
  return Math.min(grounded ? civ.patternStart : Infinity, brinkYear(civ))
}

/* The orbit of a builder's destination when no world sets it: the middle of the habitable zone of a star of `massSun` suns, in the systems' x units. */
export function hzMiddleX(massSun: number, auPerX: number): number {
  return (TRIPS.hzMiddleAU * Math.sqrt(Math.pow(Math.max(0.08, massSun), 3.5))) / auPerX
}

export function unitOf(h: number): number {
  return h / UNIT
}

export interface LaneKey {
  seed: number
  sysId: number
  civ: number
  kind: number
  fromSlot: number
  fromMoon: number
  toSlot: number
  toSub: number
}

/* The identity of a lane of one system, from its ends. */
export function laneKeyOf(k: LaneKey): number {
  let h = hash32(hash32(k.seed, k.sysId), k.civ * 8 + k.kind)
  h = hash32(h, (k.fromSlot + 8) * 64 + (k.fromMoon + 1))
  return hash32(h, (k.toSlot + 8) * 64 + (k.toSub + 1))
}

/* The depart year of trip n on a lane of this period: one per period, at a hash-picked place in it, so the order of n is the order of the years and a trip is the same whenever it is made. */
export function departOf(laneKey: number, n: number, period: number): number {
  return (n + unitOf(hash32(laneKey, n))) * period
}

export function tripIdOf(laneKey: number, n: number): number {
  return hash32(laneKey ^ 0x5bd1e995, n)
}

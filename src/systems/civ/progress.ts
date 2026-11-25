import { KEY, OPTION, STAGE, TP } from './config'
import { effectOf } from './patterns'
import type { Civ, CivWorld } from './types'
import { coverAt } from './vars'
import { pushKey } from './world'

/* Home stages advance by progress years: each stage needs a drawn length (A1 to A4), banked at the running pattern's growth, so a pattern start or end only re-banks and reschedules one STAGE key. Stale STAGE keys carry an old token and do nothing. */

export function isHomeStage(stage: number): boolean {
  return stage >= STAGE.rising && stage <= STAGE.spacefaring
}

export function bank(civ: Civ, year: number): void {
  civ.banked = Math.min(civ.need, civ.banked + Math.max(0, year - civ.bankedAt) * civ.growth)
  civ.bankedAt = year
}

export function growthOf(civ: Civ): number {
  if (civ.stage === STAGE.rising) {
    return 1
  }
  const e = effectOf(civ.pattern, civ.phase)
  if (civ.stage === STAGE.spacefaring && e?.leapGrowth !== undefined) {
    return e.leapGrowth
  }
  return e?.growth ?? 1
}

/* Waiting on the leap TP, a spacefaring civ has no next stage to schedule. */
export function scheduleStage(w: CivWorld, civ: Civ, year: number): void {
  if (!isHomeStage(civ.stage) || (civ.stage === STAGE.spacefaring && civ.tpState[TP.leap] !== 0)) {
    return
  }
  civ.stageToken++
  const left = Math.max(0, civ.need - civ.banked)
  pushKey(w, year + Math.max(1, Math.ceil(left / civ.growth)), KEY.stage, civ.id, civ.stageToken)
}

export function setGrowth(w: CivWorld, civ: Civ, year: number): void {
  bank(civ, year)
  const g = growthOf(civ)
  if (g !== civ.growth) {
    civ.growth = g
    scheduleStage(w, civ, year)
  }
}

export function enterStage(w: CivWorld, civ: Civ, stage: number, year: number, need: number): void {
  civ.stage = stage
  civ.stageYear = year
  civ.need = need
  civ.banked = 0
  civ.bankedAt = year
  civ.growth = growthOf(civ)
  civ.C = coverAt(civ, year)
  scheduleStage(w, civ, year)
}

/* Race at the filter halves the leap wait, whether it is running or still to come. */
export function raced(civ: Civ): boolean {
  return civ.tpState[TP.filter] === 3 && civ.tpOutcome[TP.filter] === OPTION.race
}

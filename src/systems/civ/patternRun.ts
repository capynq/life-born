import { BRINK_CAUSE, CIV, KEY, OPTION, SALT, STAGE, TP } from './config'
import { between, expDraw, pickIndex, unit } from './draws'
import { brink } from './ends'
import { effectOf, PATTERN, PATTERNS, type PatternEffect } from './patterns'
import { enterStage, isHomeStage, setGrowth } from './progress'
import { bankRing } from './ring'
import { civilWarEnds } from './split'
import { triggerTp } from './turns'
import type { Civ, CivWorld } from './types'
import { applyStart, driftHome, hitCover, patternVars, reachOf, stageFloor } from './vars'
import { emit, isLive, pushKey } from './world'

/* One pattern at a time per civ (design 2.2). Its length is drawn at its start; a second phase follows when the row has one. Every change re-banks home progress or refreshes the trade multipliers and R, so the rate effects hold exactly while the phase runs. */

export function refreshTrade(civ: Civ): void {
  const e = effectOf(civ.pattern, civ.phase)
  const harder = civ.tpState[TP.shortage] === 3 && civ.tpOutcome[TP.shortage] === OPTION.tradeHarder ? 2 : 1
  civ.flowMul = (e?.flow ?? 1) * harder
  civ.useMul = e?.use ?? 1
  civ.tradeCut = e?.tradeCut === true ? 1 : 0
}

function afterChange(w: CivWorld, civ: Civ, year: number): void {
  if (isHomeStage(civ.stage)) {
    setGrowth(w, civ, year)
    return
  }
  refreshTrade(civ)
  civ.R = reachOf(civ, effectOf(civ.pattern, civ.phase))
}

function startEffects(w: CivWorld, civ: Civ, e: PatternEffect | undefined, year: number, salt: number): void {
  if (e === undefined) {
    return
  }
  applyStart(civ, e)
  if (e.cover !== undefined) {
    hitCover(civ, year, between(w.seed, civ.id, year, salt, e.cover[0], e.cover[1]))
    if (e.backStage === true && civ.stage >= STAGE.worldwide && civ.stage <= STAGE.spacefaring && civ.tpState[TP.leap] === 0 && civ.C < stageFloor(civ.stage)) {
      const lower = civ.stage - 1
      enterStage(w, civ, lower, year, lower === STAGE.settled ? CIV.farmBase : CIV.industry[0])
      emit(w, 'stage', civ.id, year, lower)
    }
  }
}

function lengthOf(w: CivWorld, civ: Civ, range: readonly [number, number], year: number, salt: number): number {
  return Math.max(1, Math.round(between(w.seed, civ.id, year, salt, range[0], range[1])))
}

export function stopPattern(w: CivWorld, civ: Civ, year: number): void {
  bankRing(civ, year)
  if (civ.pattern < 0) {
    return
  }
  const pid = civ.pattern
  civ.pattern = -1
  civ.phase = 0
  civ.patternEnd = year
  civ.patternToken++
  if (pid === PATTERN.boom) {
    civ.seekRich = 0
  }
  afterChange(w, civ, year)
  emit(w, 'patternEnd', civ.id, year, pid)
}

export function startPattern(w: CivWorld, civ: Civ, pid: number, year: number): void {
  stopPattern(w, civ, year)
  const spec = PATTERNS[pid]
  civ.pattern = pid
  civ.phase = 0
  civ.patternStart = year
  civ.patternEnd = year + lengthOf(w, civ, spec.length, year, SALT.length + pid)
  civ.patternToken++
  pushKey(w, civ.patternEnd, KEY.patternEnd, civ.id, civ.patternToken)
  startEffects(w, civ, spec.effect, year, SALT.cover + pid)
  afterChange(w, civ, year)
  emit(w, 'patternStart', civ.id, year, pid)
}

function enterPhase(w: CivWorld, civ: Civ, year: number): void {
  bankRing(civ, year)
  const spec = PATTERNS[civ.pattern]
  civ.phase = 1
  civ.patternEnd = year + lengthOf(w, civ, spec.after ?? spec.length, year, SALT.length + 64 + civ.pattern)
  civ.patternToken++
  pushKey(w, civ.patternEnd, KEY.patternEnd, civ.id, civ.patternToken)
  startEffects(w, civ, spec.afterEffect, year, SALT.cover + 64 + civ.pattern)
  afterChange(w, civ, year)
  emit(w, 'patternPhase', civ.id, year, civ.pattern)
}

/* The home set's next pattern: one keyed exponential wait at the summed hazard (A12, per kyr), then a keyed pick at that key with the variables of that year. */
export function scheduleHomePattern(w: CivWorld, civ: Civ, year: number): void {
  if (civ.stage < STAGE.settled || civ.stage > STAGE.spacefaring || civ.pattern >= 0) {
    return
  }
  const v = patternVars(civ, 0, year)
  let rate = 0
  for (const spec of PATTERNS) {
    rate += spec.home ? spec.odds(v) : 0
  }
  civ.patternToken++
  if (rate <= 0) {
    return
  }
  const wait = expDraw(w.seed, civ.id, year, SALT.homeWait, 1000 / rate)
  pushKey(w, year + Math.max(1, Math.ceil(wait)), KEY.homePattern, civ.id, civ.patternToken)
}

export function onHomePattern(w: CivWorld, civ: Civ, token: number, year: number): void {
  if (token !== civ.patternToken || civ.pattern >= 0 || civ.stage < STAGE.settled || civ.stage > STAGE.spacefaring) {
    return
  }
  driftHome(civ, year)
  const v = patternVars(civ, 0, year)
  const weights = PATTERNS.map((spec) => (spec.home ? spec.odds(v) : 0))
  const pid = pickIndex(weights, unit(w.seed, civ.id, year, SALT.homePick))
  if (pid >= 0) {
    startPattern(w, civ, pid, year)
  } else {
    scheduleHomePattern(w, civ, year)
  }
}

export function onPatternEnd(w: CivWorld, civ: Civ, token: number, year: number): void {
  if (token !== civ.patternToken || !isLive(civ) || civ.pattern < 0) {
    return
  }
  const pid = civ.pattern
  const spec = PATTERNS[pid]
  if (isHomeStage(civ.stage)) {
    driftHome(civ, year)
  }
  if (civ.phase === 0 && spec.after !== undefined) {
    if (pid === PATTERN.tradeBoom && unit(w.seed, civ.id, year, SALT.boom) >= CIV.tradeBoomShortage) {
      stopPattern(w, civ, year)
      return
    }
    enterPhase(w, civ, year)
    if (pid === PATTERN.tradeBoom) {
      triggerTp(w, civ, TP.shortage, year)
    }
    return
  }
  const broke = pid === PATTERN.civilWar ? civilWarEnds(w, civ, year) : false
  stopPattern(w, civ, year)
  if (broke) {
    brink(w, civ, year, BRINK_CAUSE.collapse)
  }
  scheduleHomePattern(w, civ, year)
}

import { BRINK_CAUSE, CIV, END, SALT, STAGE, TP } from './config'
import { contact } from './contact'
import { between, expDraw } from './draws'
import { brink, endCiv } from './ends'
import { scheduleHomePattern, stopPattern } from './patternRun'
import { sendVoyagers, startReplicating } from './probes'
import { bank, enterStage, isHomeStage, raced, scheduleStage } from './progress'
import { triggerTp } from './turns'
import type { Birth, Civ, CivWorld } from './types'
import { driftHome, reachOf } from './vars'
import { claimLight, emit, isLive, moveLight, newCiv, scheduleDusk } from './world'

/* The home arc (design 2.1): RISING, then SETTLED, WORLDWIDE and SPACEFARING as year-resolved keys, the filter 60 to 200 years into the industrial age and the leap at the end of the leap wait. No per-year ticks: between keys, cover and the variables are closed forms. */

export function foundMinds(w: CivWorld, birth: Birth, year: number): Civ {
  const civ = newCiv(w, { home: birth.home, slot: birth.slot, run: birth.run, ice: birth.ice, galaxy: w.graph.galaxy[birth.home], born: year, stage: STAGE.rising, parent: -1 })
  enterStage(w, civ, STAGE.rising, year, CIV.riseBase + expDraw(w.seed, civ.id, year, SALT.rise, CIV.riseMean))
  scheduleDusk(w, civ, year)
  emit(w, 'found', civ.id, year, 0, birth.home)
  return civ
}

function leapNeed(w: CivWorld, civ: Civ, year: number): number {
  const wait = CIV.leapBase + expDraw(w.seed, civ.id, year, SALT.leap, CIV.leapMean)
  return wait * (civ.ice ? CIV.leapIce : 1) * (raced(civ) ? CIV.raceLeap : 1)
}

export function onStageKey(w: CivWorld, civ: Civ, token: number, year: number): void {
  if (token !== civ.stageToken || !isHomeStage(civ.stage)) {
    return
  }
  bank(civ, year)
  driftHome(civ, year)
  switch (civ.stage) {
    case STAGE.rising:
      enterStage(w, civ, STAGE.settled, year, CIV.farmBase + expDraw(w.seed, civ.id, year, SALT.farm, CIV.farmMean))
      scheduleHomePattern(w, civ, year)
      break
    case STAGE.settled:
      enterStage(w, civ, STAGE.worldwide, year, between(w.seed, civ.id, year, SALT.industry, CIV.industry[0], CIV.industry[1]))
      if (civ.tpState[TP.filter] === 0) {
        triggerTp(w, civ, TP.filter, year + Math.round(between(w.seed, civ.id, year, SALT.filterIn, CIV.filterIn[0], CIV.filterIn[1])) - 1)
      }
      break
    case STAGE.worldwide:
      enterStage(w, civ, STAGE.spacefaring, year, leapNeed(w, civ, year))
      sendVoyagers(w, civ, year)
      break
    default:
      triggerTp(w, civ, TP.leap, year)
      return
  }
  emit(w, 'stage', civ.id, year, civ.stage)
}

/* Race decided while the leap wait runs: the rest of the wait halves. */
export function applyRace(w: CivWorld, civ: Civ, year: number): void {
  if (civ.stage !== STAGE.spacefaring || civ.tpState[TP.leap] !== 0) {
    return
  }
  bank(civ, year)
  civ.need = civ.banked + (civ.need - civ.banked) * CIV.raceLeap
  scheduleStage(w, civ, year)
}

/* The Fall (A19): a home dark age back to farms, never an ending. */
export function homeFall(w: CivWorld, civ: Civ, year: number): void {
  enterStage(w, civ, STAGE.settled, year, between(w.seed, civ.id, year, SALT.fall + 1, CIV.fallYears[0], CIV.fallYears[1]))
  emit(w, 'stage', civ.id, year, civ.stage)
}

/* Takes the home light, or meets its owner (the zoo case: born inside another civ's lights) and takes it over. */
function settleHome(w: CivWorld, civ: Civ, year: number): void {
  const owner = w.lights.owner[civ.home]
  if (owner < 0) {
    claimLight(w, civ, civ.home, year)
    return
  }
  if (owner !== civ.id) {
    contact(w, civ, w.civs[owner], year)
    moveLight(w, civ.home, civ.id)
  }
}

function leaveHome(w: CivWorld, civ: Civ, stage: number, year: number): void {
  stopPattern(w, civ, year)
  civ.stage = stage
  civ.stageYear = year
  civ.need = 0
  civ.banked = 0
  civ.growth = 1
  civ.stageToken++
  civ.C = 0.55
  civ.damage = 0
  civ.lastTier = year
  civ.varsAt = year
  settleHome(w, civ, year)
  civ.R = reachOf(civ, null)
  emit(w, 'stage', civ.id, year, stage)
}

export function startStarfaring(w: CivWorld, civ: Civ, year: number): void {
  if (civ.stage === STAGE.inward) {
    civ.stage = STAGE.starfaring
    civ.stageYear = year
    civ.R = reachOf(civ, null)
    emit(w, 'stage', civ.id, year, civ.stage)
    startReplicating(w, civ, year)
    return
  }
  leaveHome(w, civ, STAGE.starfaring, year)
  startReplicating(w, civ, year)
}

export function startInward(w: CivWorld, civ: Civ, year: number): void {
  leaveHome(w, civ, STAGE.inward, year)
}

/* The home world died (lifeFell on the home slot). Before the leap this is the first physics ending; an inward civ reaches the brink; a starfaring civ meets a crisis. */
export function homeLost(w: CivWorld, civ: Civ, year: number): void {
  if (!isLive(civ)) {
    return
  }
  if (isHomeStage(civ.stage)) {
    endCiv(w, civ, year, END.worldLost, true)
  } else if (civ.stage === STAGE.inward) {
    brink(w, civ, year, BRINK_CAUSE.home)
  } else {
    triggerTp(w, civ, TP.crisis, year)
  }
}

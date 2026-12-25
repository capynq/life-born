import { BRINK_CAUSE, CIV, END, KEY, OPTION, RELATION, SALT, STAGE, TP } from './config'
import { setRelation } from './contact'
import { between, unit } from './draws'
import { endCiv, fallCause } from './ends'
import { applyRace, homeFall, startInward, startStarfaring } from './home'
import { PATTERN } from './patterns'
import { refreshTrade, startPattern } from './patternRun'
import { scatter } from './split'
import { closeAsk } from './askers'
import type { Civ, CivWorld } from './types'
import { emit, isLive, pushKey } from './world'

/* One place applies a TP's outcome, for the deadline key and for an answer alike; an answer's draws are keyed by the year it arrived. */
export function resolveTp(w: CivWorld, civ: Civ, kind: number, option: number, year: number): void {
  if (!isLive(civ) || civ.tpState[kind] !== 2 || option < 0) {
    return
  }
  civ.tpState[kind] = 3
  civ.tpOutcome[kind] = option
  closeAsk(w, civ.id, kind)
  emit(w, 'tpDecide', civ.id, year, kind, option)
  switch (kind) {
    case TP.filter:
      return filter(w, civ, option, year)
    case TP.leap:
      return option === OPTION.go ? startStarfaring(w, civ, year) : startInward(w, civ, year)
    case TP.contact:
      return contactOutcome(w, civ, option, year)
    case TP.crisis:
      return crisis(w, civ, option, year)
    case TP.shortage:
      return shortage(w, civ, option, year)
    default:
      return brinkOutcome(w, civ, option, year)
  }
}

function filter(w: CivWorld, civ: Civ, option: number, year: number): void {
  const failure = option === OPTION.race ? CIV.fallRace : CIV.fallRestraint
  if (unit(w.seed, civ.id, year, SALT.fall) < failure && civ.tpState[TP.leap] === 0) {
    homeFall(w, civ, year)
    startPattern(w, civ, PATTERN.homeDark, year)
    return
  }
  if (option === OPTION.race) {
    applyRace(w, civ, year)
  }
}

function contactOutcome(w: CivWorld, civ: Civ, option: number, year: number): void {
  const other = w.civs[civ.tpCause[TP.contact]]
  if (other === undefined) {
    return
  }
  if (option === OPTION.union && isLive(other)) {
    /* The end reads whom they joined, to hand the lights on; a refused end leaves them their own. */
    civ.joined = other.id
    if (!endCiv(w, civ, year, END.other)) {
      civ.joined = -1
    }
    return
  }
  setRelation(w, civ.id, other.id, option === OPTION.trade ? RELATION.trade : RELATION.border)
}

function boomTowardRich(w: CivWorld, civ: Civ, year: number): void {
  if (civ.stage !== STAGE.starfaring) {
    return
  }
  startPattern(w, civ, PATTERN.boom, year)
  civ.seekRich = 1
}

function crisis(w: CivWorld, civ: Civ, option: number, year: number): void {
  if (option === OPTION.shelter) {
    civ.K = Math.min(1, civ.K + 0.1)
    return
  }
  if (civ.stage === STAGE.inward) {
    startStarfaring(w, civ, year)
    return
  }
  boomTowardRich(w, civ, year)
}

function shortage(w: CivWorld, civ: Civ, option: number, year: number): void {
  if (option === OPTION.tradeHarder) {
    refreshTrade(civ)
  } else if (option === OPTION.seekRich) {
    boomTowardRich(w, civ, year)
  } else {
    civ.take = 1
  }
}

function brinkOutcome(w: CivWorld, civ: Civ, option: number, year: number): void {
  const cause = civ.tpCause[TP.brink]
  switch (option) {
    case OPTION.endure:
      civ.endured = 1
      startPattern(w, civ, PATTERN.darkAge, year)
      if (cause === BRINK_CAUSE.dusk) {
        pushKey(w, year + between(w.seed, civ.id, year, SALT.fade, CIV.fadeYears[0], CIV.fadeYears[1]), KEY.fade, civ.id)
      }
      return
    case OPTION.ascend:
      endCiv(w, civ, year, END.self)
      return
    case OPTION.scatter:
      scatter(w, civ, year, END.faded)
      return
    case OPTION.fall:
      endCiv(w, civ, year, cause === BRINK_CAUSE.home ? END.cosmic : fallCause(civ))
      return
    default:
      civ.endured = 1
      if (civ.stage === STAGE.inward) {
        startStarfaring(w, civ, year)
      }
  }
}

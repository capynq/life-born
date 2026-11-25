import { CIV, KEY, SALT, TP } from './config'
import { pickIndex, unit } from './draws'
import type { Civ, CivWorld } from './types'
import { emit, isLive, pushKey } from './world'

/* Turning points (design 1.4 and 2.4): six independent slots per civ, one of each kind. A TP opens one year after its trigger and resolves at openedYear + deadline with the civ's own keyed draw, unless an answer came first. Watching only adds an ask row: no key, no seq and no draw depends on it. */

export function watchKey(w: CivWorld, civ: Civ): string {
  return `${w.graph.sys[civ.home]}:${civ.slot}`
}

export function isWatched(w: CivWorld, civ: Civ): boolean {
  return civ.slot >= 0 && w.watch.has(watchKey(w, civ))
}

/* Counts the TP when it triggers, so the end rule sees it at once. Returns false when that kind was already used. */
export function triggerTp(w: CivWorld, civ: Civ, kind: number, year: number, cause = -1): boolean {
  if (!isLive(civ) || civ.tpState[kind] !== 0) {
    return false
  }
  civ.tpState[kind] = 1
  civ.tpCount++
  civ.tpCause[kind] = cause
  pushKey(w, year + 1, KEY.tpOpen, civ.id, kind)
  return true
}

export function addAsk(w: CivWorld, civ: Civ, kind: number): void {
  if (!w.asks.some((a) => a.civ === civ.id && a.tp === kind)) {
    w.asks.push({ civ: civ.id, tp: kind, opened: civ.tpOpen[kind], deadline: civ.tpOpen[kind] + CIV.deadline })
  }
}

export function closeAsk(w: CivWorld, civId: number, kind: number): void {
  const i = w.asks.findIndex((a) => a.civ === civId && a.tp === kind)
  if (i >= 0) {
    w.asks.splice(i, 1)
  }
}

export function onTpOpen(w: CivWorld, civ: Civ, kind: number, year: number): void {
  if (!isLive(civ) || civ.tpState[kind] !== 1) {
    return
  }
  civ.tpState[kind] = 2
  civ.tpOpen[kind] = year
  if (isWatched(w, civ)) {
    addAsk(w, civ, kind)
  }
  pushKey(w, year + CIV.deadline, KEY.tpDecide, civ.id, kind)
  emit(w, 'tpOpen', civ.id, year, kind)
}

/* The unwatched weights of each option (design 2.4, A19 to A25). */
export function optionWeights(w: CivWorld, civ: Civ, kind: number): number[] {
  switch (kind) {
    case TP.filter: {
      const restraint = Math.min(1, CIV.restraintBase + CIV.restraintCaution * civ.caution)
      return [restraint, 1 - restraint]
    }
    case TP.leap: {
      const go = (CIV.goBase + CIV.goDrive * civ.drive) * (civ.ice ? CIV.goIce : 1)
      return [go, 1 - go]
    }
    case TP.contact: {
      const other = w.civs[civ.tpCause[TP.contact]]
      const union = other !== undefined && isLive(other) && other.lights >= CIV.unionRatio * Math.max(1, civ.lights)
      return [CIV.contact[0], CIV.contact[1], union ? CIV.contact[2] : 0]
    }
    case TP.crisis:
      return [...CIV.crisisOptions]
    case TP.shortage:
      return [...CIV.shortageOptions]
    default: {
      const cause = civ.tpCause[TP.brink]
      const table = cause === 0 ? CIV.brink.dusk : cause === 3 ? CIV.brink.home : CIV.brink.collapse
      return [...table]
    }
  }
}

/* The option a civ picks for itself at its deadline: the same draw whether watched or not. -1 when the TP is no longer open. */
export function decideTp(w: CivWorld, civ: Civ, kind: number, year: number): number {
  if (!isLive(civ) || civ.tpState[kind] !== 2) {
    return -1
  }
  return pickIndex(optionWeights(w, civ, kind), unit(w.seed, civ.id, year, SALT.tp + kind))
}

/* Whether an answered option is one the civ could take now (union needs the size ratio, a brink option needs its cause). */
export function optionAllowed(w: CivWorld, civ: Civ, kind: number, option: number): boolean {
  const weights = optionWeights(w, civ, kind)
  return option >= 0 && option < weights.length && weights[option] > 0
}

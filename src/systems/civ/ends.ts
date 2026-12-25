import { forgetAsker } from './askers'
import { BRINK_CAUSE, END, KEY, STAGE, TP } from './config'
import { ROW } from './heap'
import { PATTERN } from './patterns'
import { startPattern, stopPattern } from './patternRun'
import { fadeMarks } from './probes'
import { triggerTp } from './turns'
import type { Civ, CivWorld } from './types'
import { emit, isLive, pushKey, queueRelabel } from './world'

const DUSK_RETRY = 10e6

/* The end rule (design 2.4): a civ ends only through the outcome of its third TP or later, or after an Endure. The two physics endings (the world lost before the leap, the universe halted) are the only exceptions. This is the one place a civ ends; a non-physics ending that would break the rule becomes a dark age and emits a guard event, which the tests count. Its lights go to the civ it joined, or are released, except those a pending breakaway of it was promised. */
export function endCiv(w: CivWorld, civ: Civ, year: number, cause: number, physics = false): boolean {
  if (!isLive(civ)) {
    return false
  }
  if (!physics && civ.tpCount < 3) {
    emit(w, 'guard', civ.id, year, cause)
    if (civ.stage === STAGE.starfaring || civ.stage === STAGE.inward) {
      startPattern(w, civ, PATTERN.darkAge, year)
    }
    return false
  }
  stopPattern(w, civ, year)
  civ.stage = STAGE.ended
  civ.ended = year
  civ.cause = cause
  const at = w.live.indexOf(civ.id)
  if (at >= 0) {
    w.live.splice(at, 1)
  }
  forgetAsker(w, civ.id)
  const promised = new Set<number>()
  for (const birth of w.births) {
    if (birth !== null && birth.parent === civ.id) {
      for (const light of birth.cluster) {
        promised.add(light)
      }
    }
  }
  const t = w.lights
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] === civ.id && !promised.has(t.light[s])) {
      queueRelabel(w, t.light[s], civ.id, civ.joined)
    }
  }
  fadeMarks(w, civ, year)
  emit(w, 'ended', civ.id, year, cause)
  return true
}

/* A Fall ends with its cause: lights lost to dying hosts read cosmic, lights lost to conflict read as overrun, anything else self-made. */
export function fallCause(civ: Civ): number {
  if (civ.lostConflict > civ.lostHosts && civ.lostConflict > 0) {
    return END.other
  }
  if (civ.lostHosts > 0 && civ.lights === 0) {
    return END.cosmic
  }
  return END.self
}

/* The years at which a people's end is already fixed, by civ id: the fade after an Endure at dusk, or the dusk of one that has endured (that brink asks nothing). The latest it can be: a union or another brink may come first. */
export function endDates(w: CivWorld): Map<number, number> {
  const out = new Map<number, number>()
  const { rows, size } = w.heap
  for (let o = 0; o < size * ROW; o += ROW) {
    const kind = rows[o + 3]
    const civ = rows[o + 4]
    if (kind === KEY.fade || (kind === KEY.dusk && w.civs[civ].endured === 1)) {
      out.set(civ, Math.min(out.get(civ) ?? Infinity, rows[o]))
    }
  }
  return out
}

/* The peoples whose dusk key still to come is under `years` away: it stands at `civ.dusk`, or at the retry of one that fell before they reached the stars. */
export function duskWithin(w: CivWorld, years: number): Set<number> {
  const out = new Set<number>()
  const { rows, size } = w.heap
  for (let o = 0; o < size * ROW; o += ROW) {
    if (rows[o + 3] === KEY.dusk && rows[o] - w.civYear < years) {
      out.add(rows[o + 4])
    }
  }
  return out
}

/* A brink condition. After an Endure or a Flee the next one ends the civ with no TP; while a brink TP is pending nothing more happens; a civ with fewer than two TPs behind it (never past the leap) only gets a dark age. */
export function brink(w: CivWorld, civ: Civ, year: number, cause: number): void {
  if (!isLive(civ)) {
    return
  }
  if (civ.stage !== STAGE.starfaring && civ.stage !== STAGE.inward) {
    if (cause === BRINK_CAUSE.dusk) {
      pushKey(w, year + DUSK_RETRY, KEY.dusk, civ.id)
    }
    return
  }
  if (civ.endured === 1) {
    endCiv(w, civ, year, cause === BRINK_CAUSE.dusk ? END.faded : fallCause(civ))
    return
  }
  if (civ.tpState[TP.brink] !== 0) {
    return
  }
  if (civ.tpCount < 2) {
    startPattern(w, civ, PATTERN.darkAge, year)
    return
  }
  triggerTp(w, civ, TP.brink, year, cause)
}

/* The universe halts: every live civ ends at this year (physics). */
export function endUniverse(w: CivWorld, year: number): void {
  for (const id of [...w.live]) {
    endCiv(w, w.civs[id], year, END.universe, true)
  }
  w.halted = true
}

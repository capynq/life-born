import { BRINK_CAUSE, CIV, END, STAGE, TP } from './config'
import { brink, endCiv } from './ends'
import { effectOf } from './patterns'
import { isHomeStage } from './progress'
import { triggerTp } from './turns'
import type { Civ, CivWorld } from './types'
import { reachOf } from './vars'
import { emit, isLive, moveCapital } from './world'

/* A civ's seat (P2a, design 2026-11-26-powers 2.4): the world it is heard through, its birth world until it loses one. The fields are lazy, so a civ that never loses its world keeps the shape and the digest it had. */

export interface Seat {
  light: number
  slot: number
}

export const SEATLESS = -1

/* What losing the seat world does: the branch homeLost takes, which the hand's preview names before anything is fed to the model. */
export const LOSS = { none: 0, ends: 1, inwardEnds: 2, brinkPending: 3, darkAge: 4, brink: 5, seatMoves: 6, seatless: 7 } as const

export function seatOf(civ: Civ): Seat {
  return { light: civ.seatLight ?? civ.home, slot: civ.seatSlot ?? civ.slot }
}

export const isSeatless = (civ: Civ): boolean => civ.seatLight === SEATLESS

/* A seat held explicitly (moved, returned, or lost) is heard on any fall; an unmoved birth world only on a fall from minds. */
export const heldSeat = (civ: Civ): boolean => civ.seatLight !== undefined

export function lostOf(civ: Civ): Seat | null {
  return civ.lostAt === undefined || civ.lostAt < 0 || civ.lostLight === undefined || civ.lostSlot === undefined ? null : { light: civ.lostLight, slot: civ.lostSlot }
}

export const sameWorld = (a: Seat, light: number, slot: number): boolean => a.light === light && a.slot === slot

/* A live civ's birth world, seat or waiting lost world: a minds arrival there founds no second civ. */
export function claimedBy(w: CivWorld, light: number, slot: number): number {
  for (const id of w.live) {
    const civ = w.civs[id]
    const lost = lostOf(civ)
    if ((civ.home === light && civ.slot === slot) || sameWorld(seatOf(civ), light, slot) || (lost !== null && sameWorld(lost, light, slot))) {
      return id
    }
  }
  return -1
}

/* The branch, from the civ's state and the seat candidate the sim found among its lights (null for none). */
export function lossBranch(civ: Civ, seat: Seat | null): number {
  if (!isLive(civ) || isSeatless(civ) || civ.slot < 0) {
    return LOSS.none
  }
  if (isHomeStage(civ.stage)) {
    return LOSS.ends
  }
  if (civ.stage === STAGE.inward) {
    if (civ.endured === 1) {
      return LOSS.inwardEnds
    }
    if (civ.tpState[TP.brink] !== 0) {
      return LOSS.brinkPending
    }
    return civ.tpCount < 2 ? LOSS.darkAge : LOSS.brink
  }
  return seat === null ? LOSS.seatless : LOSS.seatMoves
}

/* A starfaring loss also opens the crisis turning point while it is unused. */
export const lossCrisis = (civ: Civ, branch: number): boolean => (branch === LOSS.seatMoves || branch === LOSS.seatless) && civ.tpState[TP.crisis] === 0

function moveSeat(w: CivWorld, civ: Civ, seat: Seat, year: number): void {
  civ.seatLight = seat.light
  civ.seatSlot = seat.slot
  moveCapital(w, civ, seat.light)
  emit(w, 'seat', civ.id, year, seat.light, seat.slot)
}

function unseat(civ: Civ): void {
  civ.seatLight = SEATLESS
  civ.seatSlot = SEATLESS
}

/* The seat world died (a fall heard on it, or its host left the universe with it, `gone`). Before the leap the civ ends, a physics ending; an inward civ reaches its brink and is left seatless; a starfaring civ moves its seat and capital to the candidate, paying P x seatLossP and K x seatLossK, or is left seatless, then meets the crisis if unused. A survivor records the world as lost unless it is gone, so it can return when the world is safe. */
export function homeLost(w: CivWorld, civ: Civ, year: number, seat: Seat | null = null, gone = false): void {
  const branch = lossBranch(civ, seat)
  if (branch === LOSS.none) {
    return
  }
  if (branch === LOSS.ends) {
    endCiv(w, civ, year, END.worldLost, true)
    return
  }
  const lost = seatOf(civ)
  if (civ.stage === STAGE.inward) {
    brink(w, civ, year, BRINK_CAUSE.home)
    if (isLive(civ)) {
      unseat(civ)
    }
  } else {
    if (seat === null) {
      unseat(civ)
    } else {
      moveSeat(w, civ, seat, year)
      civ.P *= CIV.seatLossP
      civ.K *= CIV.seatLossK
      civ.R = reachOf(civ, effectOf(civ.pattern, civ.phase))
    }
    triggerTp(w, civ, TP.crisis, year)
  }
  if (isLive(civ) && !gone) {
    civ.lostLight = lost.light
    civ.lostSlot = lost.slot
    civ.lostAt = year
  }
}

/* A seatless civ takes a seat the sim found (its birth world first), with no penalty. */
export function reseat(w: CivWorld, civ: Civ, seat: Seat, year: number): void {
  if (isLive(civ) && isSeatless(civ)) {
    moveSeat(w, civ, seat, year)
  }
}

/* The lost world is safe again (the return): the civ resettles it, and it is the seat again when the sim found life on it (`living`) and it is the birth world or the civ is seatless. */
export function worldSafe(w: CivWorld, civ: Civ, year: number, living: boolean): void {
  const lost = lostOf(civ)
  if (lost === null || !isLive(civ)) {
    return
  }
  civ.lostAt = -1
  if (living && (sameWorld(lost, civ.home, civ.slot) || isSeatless(civ))) {
    moveSeat(w, civ, lost, year)
  }
  emit(w, 'resettle', civ.id, year, lost.light, lost.slot)
}

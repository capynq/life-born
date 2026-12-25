import { ASKER, CIV } from './config'
import type { Civ, CivWorld } from './types'
import { isLive } from './world'

/* Which peoples may ask the player at their turning points (CivWorld.askers, by civ id; absent while none may), and the ask rows that follows. A saved home world (CivWorld.watch) turns its people on, the card's key any people. None of it is model state: no key, no seq and no draw depends on it. */

export function watchKey(w: CivWorld, civ: Civ): string {
  return `${w.graph.sys[civ.home]}:${civ.slot}`
}

export function mayAsk(w: CivWorld, civId: number): boolean {
  return w.askers?.has(civId) === true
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

/* Off, or the people has ended: it leaves the set and asks nothing more. */
export function forgetAsker(w: CivWorld, civId: number): void {
  w.askers?.delete(civId)
  w.asks = w.asks.filter((a) => a.civ !== civId)
}

/* Turns one reason on; a people newly on asks about what is already open. */
function turnOn(w: CivWorld, civ: Civ, reason: number): void {
  const askers = (w.askers ??= new Map())
  const had = askers.get(civ.id) ?? 0
  askers.set(civ.id, had | reason)
  if (had !== 0) {
    return
  }
  for (let tp = 0; tp < civ.tpState.length; tp++) {
    if (civ.tpState[tp] === 2) {
      addAsk(w, civ, tp)
    }
  }
}

export function askByKey(w: CivWorld, civId: number, on: boolean): void {
  const civ = w.civs[civId]
  if (civ === undefined || !isLive(civ)) {
    return
  }
  if (on) {
    turnOn(w, civ, ASKER.key)
  } else {
    forgetAsker(w, civ.id)
  }
}

/* A saved home world, or one let go. The page sends "on" again for every saved world after a load, so a repeat does nothing: it must not undo a key that turned the people off. Letting go keeps a people the key turned on. */
export function watchWorld(w: CivWorld, sysId: number, slot: number, on: boolean): void {
  const key = `${sysId}:${slot}`
  if (on === w.watch.has(key)) {
    return
  }
  if (on) {
    w.watch.add(key)
  } else {
    w.watch.delete(key)
  }
  for (const civ of w.civs) {
    if (!isLive(civ) || civ.slot < 0 || watchKey(w, civ) !== key) {
      continue
    }
    if (on) {
      turnOn(w, civ, ASKER.world)
    } else if (((w.askers?.get(civ.id) ?? 0) & ASKER.key) === 0) {
      forgetAsker(w, civ.id)
    } else {
      w.askers?.set(civ.id, ASKER.key)
    }
  }
}

/* A people that rises on a saved home world may ask, as the one there before it did. A breakaway has no world (slot -1) and starts off. */
export function askerBorn(w: CivWorld, civ: Civ): void {
  if (civ.slot >= 0 && w.watch.has(watchKey(w, civ))) {
    turnOn(w, civ, ASKER.world)
  }
}

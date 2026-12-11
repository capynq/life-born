import { CIV, KEY, TP } from './config'
import { contact } from './contact'
import { claimedBy, homeLost, type Seat } from './seat'
import { clearSwarm } from './swarm'
import { triggerTp } from './turns'
import type { Birth, Civ, CivWorld } from './types'
import { birthPrio, emit, isLive, loseLight, moveLight, pushKey } from './world'

/* The model's inputs from the sim (design 3.1), as plain calls at the current year: a founding, a lost home, a home warning, a dying host, a galaxy merger. C3 wires them to lifeRose, lifeFell, hostMoved and successor. */

export interface MindsBirth {
  light: number
  slot: number
  run: number
  ice: boolean
}

/* lifeRose to minds: the founding key at `year`; same-year foundings get ids in (kind, sysId, slot) order. A world a live civ was born on, sits on or waits to return to founds no second civ (powers design 2.4). */
export function queueFound(w: CivWorld, minds: MindsBirth, year: number): void {
  if (claimedBy(w, minds.light, minds.slot) >= 0) {
    return
  }
  const birth: Birth = { kind: 0, home: minds.light, slot: minds.slot, run: minds.run, ice: minds.ice ? 1 : 0, parent: -1, cluster: [] }
  w.births.push(birth)
  pushKey(w, year, KEY.found, -1, w.births.length - 1, 0, birthPrio(0, w.graph.sys[minds.light], minds.slot))
}

function shareOf(w: CivWorld, civ: Civ): number {
  const t = w.lights
  let sum = 0
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] === civ.id) {
      sum += t.share[s]
    }
  }
  return sum
}

/* A22: losing the capital, or a light that holds crisisShare of the civ's share, opens the crisis TP. */
function crisisOnLoss(w: CivWorld, civ: Civ, light: number, year: number): void {
  const s = w.lights.slotOf[light]
  if (s < 0 || !isLive(civ)) {
    return
  }
  const total = shareOf(w, civ)
  if (civ.capital === light || (total > 0 && w.lights.share[s] / total >= CIV.crisisShare)) {
    triggerCrisis(w, civ, year)
  }
}

/* Crises come only after the leap: before it, a civ has fewer than two TPs behind it. */
function triggerCrisis(w: CivWorld, civ: Civ, year: number): void {
  if (civ.tpCount >= 2) {
    triggerTp(w, civ, TP.crisis, year)
  }
}

/* A17 conflict: the light flips to the short side. */
function flipOnce(w: CivWorld, light: number, to: number, year: number): void {
  const o = w.lights.owner[light]
  if (o < 0 || o === to || !isLive(w.civs[to])) {
    return
  }
  const loser = w.civs[o]
  crisisOnLoss(w, loser, light, year)
  loser.lostConflict++
  moveLight(w, light, to)
  emit(w, 'flip', o, year, light, to)
}

/* A27: a white-dwarf host keeps the light at share x0.3 and richness x0.5 (the settled row's; the graph is the caller's input and stays as given); a neutron star or black hole loses it, and neighbours within one hop lose share x0.8. */
function hostLostOnce(w: CivWorld, light: number, dwarf: boolean, year: number): void {
  const t = w.lights
  const s = t.slotOf[light]
  if (dwarf) {
    if (s >= 0) {
      t.share[s] *= CIV.wdShare
      t.rich[s] *= CIV.wdRich
    }
    return
  }
  clearSwarm(t, light)
  const g = w.graph
  for (let e = g.nStart[light]; e < g.nStart[light + 1] && g.nDist[e] <= CIV.distScale; e++) {
    const sj = t.slotOf[g.nIdx[e]]
    if (sj >= 0) {
      t.share[sj] *= CIV.hopShare
    }
  }
  if (s < 0) {
    return
  }
  const civ = w.civs[t.owner[light]]
  crisisOnLoss(w, civ, light, year)
  civ.lostHosts++
  loseLight(w, light, year)
  emit(w, 'abandon', civ.id, year, light)
}

/* lifeFell on a civ's seat world, or its host gone with it (`gone`): `seat` is the sim's seat candidate among the civ's other lights, null for none (the C2 replay has no colony life). */
export function homeWorldLost(w: CivWorld, civId: number, year: number, seat: Seat | null = null, gone = false): void {
  homeLost(w, w.civs[civId], year, seat, gone)
  w.script?.(w, year)
}

/* The home's habitable end is crisisWarnMyr or less ahead. */
export function homeWarning(w: CivWorld, civId: number, year: number): void {
  triggerCrisis(w, w.civs[civId], year)
  w.script?.(w, year)
}

/* A galaxy merger (galaxy records' successor): civs of the lighter galaxy move to the survivor's key; a civ already there meets each newcomer and faces a crisis. It rewrites the graph's galaxy column, which settling reads: the caller's graph is changed in place. */
function mergeOnce(w: CivWorld, from: number, to: number, year: number): void {
  const moved = w.live.map((id) => w.civs[id]).filter((civ) => civ.galaxy === from)
  const resident = w.live.map((id) => w.civs[id]).filter((civ) => civ.galaxy === to)
  for (const civ of moved) {
    civ.galaxy = to
  }
  for (let i = 0; i < w.graph.n; i++) {
    if (w.graph.galaxy[i] === from) {
      w.graph.galaxy[i] = to
    }
  }
  w.graph.galaxySize.set(to, (w.graph.galaxySize.get(to) ?? 0) + (w.graph.galaxySize.get(from) ?? 0))
  w.graph.galaxySize.delete(from)
  if (moved.length === 0 || resident.length === 0) {
    return
  }
  for (const civ of [...resident, ...moved]) {
    triggerCrisis(w, civ, year)
  }
  for (const a of resident) {
    for (const b of moved) {
      contact(w, a, b, year)
    }
  }
}

/* The sim's hooks run outside the key loop, so each one ends with the optional script reader, as a key does. */
export function flipLight(w: CivWorld, light: number, to: number, year: number): void {
  flipOnce(w, light, to, year)
  w.script?.(w, year)
}

export function hostLost(w: CivWorld, light: number, dwarf: boolean, year: number): void {
  hostLostOnce(w, light, dwarf, year)
  w.script?.(w, year)
}

export function galaxyMerged(w: CivWorld, from: number, to: number, year: number): void {
  mergeOnce(w, from, to, year)
  w.script?.(w, year)
}

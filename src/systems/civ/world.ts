import { yearOfStep } from '../../engine/civClock'
import { CIV, KEY, LIGHT_FLAG, RELATION, SALT, STAGE, TP_COUNT } from './config'
import { CurveMemo } from './curve'
import { unit } from './draws'
import type { LightGraph } from './graph'
import { KeyHeap, LAUNCH_NONE } from './heap'
import { LightTable, refreshAround, type Linkable } from './lights'
import { abandonSwarm, inheritSwarm } from './swarm'
import type { Civ, CivEventKind, CivWorld } from './types'
import { STOCK_START } from './vars'

const PAIR_SPAN = 2097152
const PHASE_SPAN = 1048576
const curves = new WeakMap<CivWorld, CurveMemo>()

/* A fresh model on a light graph. `step` is the first step pass to run; year keys start at its year. */
export function createWorld(seed: number, graph: LightGraph, step = 0): CivWorld {
  return {
    seed,
    graph,
    step,
    civYear: yearOfStep(step),
    nextCivId: 0,
    seq: 0,
    lightSeq: 0,
    heap: new KeyHeap(),
    civs: [],
    live: [],
    lights: new LightTable(graph.n),
    inbound: new Int32Array(graph.n).fill(-1),
    births: [],
    pairs: new Map(),
    relabel: [],
    relabelHead: 0,
    marks: new Map(),
    visited: new Map(),
    halted: false,
    watch: new Set(),
    asks: [],
    commands: [],
    commandOrder: 0,
    sink: null,
  }
}

export function curveOf(w: CivWorld): CurveMemo {
  let memo = curves.get(w)
  if (memo === undefined) {
    memo = new CurveMemo()
    curves.set(w, memo)
  }
  return memo
}

/* Every key lands at the current year or later, so a handler can never schedule into a year that has already run. */
export function pushKey(w: CivWorld, year: number, kind: number, civ: number, a = 0, b = 0, prio = 0, launch = LAUNCH_NONE): void {
  w.heap.push(Math.max(Math.floor(year), w.civYear), prio, w.seq++, kind, civ, a, b, launch)
}

/* Same-year foundings run in (birth kind, sysId, slot) order, whatever order they were queued in. */
export function birthPrio(kind: number, sysId: number, slot: number): number {
  return 1 + kind * 2 ** 41 + sysId * 256 + (slot + 1)
}

export function emit(w: CivWorld, kind: CivEventKind, civ: number, year: number, a = 0, b = 0): void {
  if (w.sink !== null) {
    w.sink(kind, civ, year, a, b)
  }
}

export function pairKey(a: number, b: number): number {
  return a < b ? a * PAIR_SPAN + b : b * PAIR_SPAN + a
}

export function relationOf(w: CivWorld, a: number, b: number): number {
  return w.pairs.get(pairKey(a, b)) ?? -1
}

export function linkable(w: CivWorld): Linkable {
  return (a, b) => {
    if (a === b) {
      return true
    }
    const r = relationOf(w, a, b)
    return r === RELATION.trade || r === RELATION.kin
  }
}

export function isLive(civ: Civ): boolean {
  return civ.stage !== STAGE.ended
}

export function newCiv(w: CivWorld, init: Pick<Civ, 'home' | 'slot' | 'run' | 'ice' | 'galaxy' | 'born' | 'stage' | 'parent'>): Civ {
  const id = w.nextCivId++
  const year = init.born
  const civ: Civ = {
    ...init,
    id,
    stageYear: year,
    need: 0,
    banked: 0,
    bankedAt: year,
    growth: 1,
    stageToken: 0,
    K: 0.6,
    P: 0.5,
    R: 0,
    T: 0.1,
    C: 0,
    damage: 0,
    damageAt: year,
    varsAt: year,
    pattern: -1,
    phase: 0,
    patternStart: -1,
    patternEnd: -1,
    patternToken: 0,
    drive: CIV.traits[0] + (CIV.traits[1] - CIV.traits[0]) * unit(w.seed, id, year, SALT.traits),
    caution: CIV.traits[0] + (CIV.traits[1] - CIV.traits[0]) * unit(w.seed, id, year, SALT.traits + 1),
    tpCount: 0,
    tpState: new Array<number>(TP_COUNT).fill(0),
    tpOpen: new Array<number>(TP_COUNT).fill(-1),
    tpOutcome: new Array<number>(TP_COUNT).fill(-1),
    tpCause: new Array<number>(TP_COUNT).fill(-1),
    capital: -1,
    lights: 0,
    peak: 0,
    carry: 0,
    lastTier: year,
    tierPhase: Math.floor(unit(w.seed, id, year, SALT.phase) * PHASE_SPAN),
    kLowSince: -1,
    pLowSince: -1,
    shortSince: -1,
    endured: 0,
    flowMul: 1,
    useMul: 1,
    seekRich: 0,
    take: 0,
    tradeCut: 0,
    lostHosts: 0,
    lostConflict: 0,
    accN: 0,
    accStock: 0,
    accShort: 0,
    accLinks: 0,
    dusk: -1,
    ended: -1,
    cause: 0,
    joined: -1,
    voyaged: 0,
    replicating: 0,
    probeMarks: 0,
    probeFlight: 0,
    ring: 0,
    ringAt: year,
  }
  w.civs.push(civ)
  w.live.push(id)
  return civ
}

/* A24: the dusk, a keyed Weibull from the civ's birth. */
export function scheduleDusk(w: CivWorld, civ: Civ, year: number): void {
  const u = unit(w.seed, civ.id, year, SALT.dusk)
  civ.dusk = year + Math.round(CIV.duskScale * Math.pow(-Math.log(u), 1 / CIV.duskShape))
  pushKey(w, civ.dusk, KEY.dusk, civ.id)
}

/* The richest light a civ holds (ties to the lower graph index), or -1. */
export function richestOf(w: CivWorld, civId: number): number {
  const t = w.lights
  let best = -1
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] !== civId) {
      continue
    }
    const light = t.light[s]
    if (best < 0 || t.rich[s] > t.rich[t.slotOf[best]] || (t.rich[s] === t.rich[t.slotOf[best]] && light < best)) {
      best = light
    }
  }
  return best
}

function markCapital(w: CivWorld, civ: Civ, light: number): void {
  civ.capital = light
  if (light >= 0) {
    w.lights.flags[w.lights.slotOf[light]] |= LIGHT_FLAG.capital
  }
}

function gained(w: CivWorld, civ: Civ, light: number): void {
  civ.lights++
  civ.peak = Math.max(civ.peak, civ.lights)
  if (civ.capital === light || civ.capital < 0 || w.lights.owner[civ.capital] !== civ.id) {
    markCapital(w, civ, light)
  }
}

/* Losing a held seat's light (conflict, abandoning, its host's death) leaves the civ seatless; the world is not lost, so nothing waits for a return. */
function lostFrom(w: CivWorld, civ: Civ, light: number): void {
  civ.lights--
  if (civ.capital === light) {
    markCapital(w, civ, richestOf(w, civ.id))
  }
  if (civ.seatLight === light) {
    civ.seatLight = -1
    civ.seatSlot = -1
  }
}

/* A seat move takes the capital with it, clearing the old light's flag (markCapital only sets one). */
export function moveCapital(w: CivWorld, civ: Civ, light: number): void {
  const old = civ.capital
  if (old >= 0 && old !== light && w.lights.owner[old] === civ.id) {
    w.lights.flags[w.lights.slotOf[old]] &= ~LIGHT_FLAG.capital
  }
  markCapital(w, civ, light)
}

/* Only an open light can be claimed (LB-121): a closed one's host has died, turned white dwarf or kept no planet. */
export function claimLight(w: CivWorld, civ: Civ, light: number, year: number): boolean {
  if (w.graph.open[light] !== 1) {
    return false
  }
  inheritSwarm(w.lights, light, year)
  w.lights.add(light, civ.id, year, w.lightSeq++, w.graph.rich[light], STOCK_START, CIV.shareStart)
  gained(w, civ, light)
  refreshAround(w.lights, w.graph, light, linkable(w))
  return true
}

/* A light lost or given up leaves its swarm behind as a derelict from `year`. */
export function loseLight(w: CivWorld, light: number, year: number): Civ | null {
  const o = w.lights.owner[light]
  if (o < 0) {
    return null
  }
  w.lights.remove(light)
  abandonSwarm(w.lights, light, year)
  const civ = w.civs[o]
  lostFrom(w, civ, light)
  refreshAround(w.lights, w.graph, light, linkable(w))
  return civ
}

export function moveLight(w: CivWorld, light: number, to: number): void {
  const o = w.lights.owner[light]
  if (o < 0 || o === to) {
    return
  }
  w.lights.setCiv(light, to)
  lostFrom(w, w.civs[o], light)
  gained(w, w.civs[to], light)
  refreshAround(w.lights, w.graph, light, linkable(w))
}

export function queueRelabel(w: CivWorld, light: number, from: number, to: number): void {
  w.relabel.push(light, from, to)
}

/* A28: at most splitBatch relabels per step; stale rows (the light changed hands) are skipped. A relabel to an ended civ releases the light. */
export function drainRelabels(w: CivWorld, year: number): void {
  let done = 0
  const q = w.relabel
  while (w.relabelHead < q.length && done < CIV.splitBatch) {
    const light = q[w.relabelHead]
    const from = q[w.relabelHead + 1]
    const to = q[w.relabelHead + 2]
    w.relabelHead += 3
    if (w.lights.owner[light] !== from) {
      continue
    }
    if (to < 0 || !isLive(w.civs[to])) {
      loseLight(w, light, year)
    } else {
      moveLight(w, light, to)
    }
    emit(w, 'relabel', from, year, light, to)
    done++
  }
  if (w.relabelHead >= q.length) {
    q.length = 0
    w.relabelHead = 0
  }
}

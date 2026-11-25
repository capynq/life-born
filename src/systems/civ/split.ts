import { CIV, KEY, LIGHT_FLAG, RELATION, SALT, STAGE, TP } from './config'
import { unit } from './draws'
import { endCiv } from './ends'
import { lightAngle, lightDist } from './graph'
import type { Birth, Civ, CivWorld } from './types'
import { reachOf } from './vars'
import { birthPrio, emit, newCiv, pairKey, pushKey, queueRelabel, scheduleDusk } from './world'

interface Row {
  light: number
  d: number
  ang: number
}

function rowsOf(w: CivWorld, civ: Civ): Row[] {
  const t = w.lights
  const cap = civ.capital
  const rows: Row[] = []
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] === civ.id) {
      const light = t.light[s]
      rows.push({ light, d: cap >= 0 ? lightDist(w.graph, cap, light) : 0, ang: cap >= 0 && light !== cap ? lightAngle(w.graph, cap, light) : 0 })
    }
  }
  return rows.sort((a, b) => a.d - b.d || a.light - b.light)
}

/* The lights beyond the median distance from the capital. */
function outerOf(w: CivWorld, civ: Civ): Row[] {
  const rows = rowsOf(w, civ)
  if (rows.length === 0) {
    return []
  }
  const median = rows[Math.floor(rows.length / 2)].d
  return rows.filter((r) => r.d > median && r.light !== civ.capital)
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI)
  return d > Math.PI ? 2 * Math.PI - d : d
}

/* A28 breakaway cluster: lights beyond the median distance, around a keyed anchor among them; at least splitMin lights, else none. */
export function findCluster(w: CivWorld, civ: Civ, year: number): number[] | null {
  const outer = outerOf(w, civ)
  if (outer.length < CIV.splitMin) {
    return null
  }
  const anchor = outer[Math.floor(unit(w.seed, civ.id, year, SALT.split) * outer.length)]
  const byAngle = [...outer].sort((a, b) => angleGap(a.ang, anchor.ang) - angleGap(b.ang, anchor.ang) || a.light - b.light)
  const k = Math.max(CIV.splitMin, Math.ceil(outer.length / 2))
  return byAngle.slice(0, k).map((r) => r.light)
}

function richestIn(w: CivWorld, lights: readonly number[]): number {
  let best = lights[0]
  for (const light of lights) {
    const r = w.graph.rich[light]
    const rb = w.graph.rich[best]
    if (r > rb || (r === rb && light < best)) {
      best = light
    }
  }
  return best
}

/* Queues a breakaway's founding key at this year; the civ id comes when the key runs, in founding order. */
export function queueBreakaway(w: CivWorld, parent: Civ, cluster: number[], year: number): void {
  const capital = richestIn(w, cluster)
  const birth: Birth = { kind: 1, home: capital, slot: -1, run: 0, ice: 0, parent: parent.id, cluster }
  w.births.push(birth)
  pushKey(w, year, KEY.found, -1, w.births.length - 1, 0, birthPrio(1, w.graph.sys[capital], -1))
}

/* A breakaway is born starfaring with its parent's filter and leap counted; its lights come over splitBatch per step, capital first. */
export function foundBreakaway(w: CivWorld, birth: Birth, year: number): Civ {
  const parent = w.civs[birth.parent]
  const civ = newCiv(w, { home: birth.home, slot: -1, run: 0, ice: 0, galaxy: parent.galaxy, born: year, stage: STAGE.starfaring, parent: parent.id })
  for (const kind of [TP.filter, TP.leap]) {
    civ.tpState[kind] = 3
    civ.tpOutcome[kind] = parent.tpOutcome[kind]
  }
  civ.tpCount = 2
  civ.K = 0.6
  civ.P = parent.P
  civ.T = 0.2
  civ.C = 0.55
  civ.capital = birth.home
  civ.R = reachOf(civ, null)
  w.pairs.set(pairKey(parent.id, civ.id), RELATION.kin)
  const order = [birth.home, ...birth.cluster.filter((light) => light !== birth.home)]
  for (const light of order) {
    queueRelabel(w, light, parent.id, civ.id)
  }
  scheduleDusk(w, civ, year)
  emit(w, 'found', civ.id, year, 1, parent.id)
  emit(w, 'split', parent.id, year, civ.id, order.length)
  return civ
}

/* A civil war splits the outer half into a faction (the flag the map's second shade reads). */
export function startCivilWar(w: CivWorld, civ: Civ): void {
  const t = w.lights
  for (const r of outerOf(w, civ)) {
    t.flags[t.slotOf[r.light]] |= LIGHT_FLAG.faction
  }
}

/* The end of a civil war: reunited (K back to 0.6) or, when the faction holds at least splitMin lights, a breakaway. Returns whether it broke away. */
export function civilWarEnds(w: CivWorld, civ: Civ, year: number): boolean {
  const t = w.lights
  const faction: number[] = []
  for (let s = 0; s < t.count; s++) {
    if (t.civ[s] === civ.id && (t.flags[s] & LIGHT_FLAG.faction) !== 0) {
      faction.push(t.light[s])
      t.flags[s] &= ~LIGHT_FLAG.faction
    }
  }
  const reunite = unit(w.seed, civ.id, year, SALT.civil) < CIV.civilReunite
  if (reunite || faction.length < CIV.splitMin) {
    civ.K = 0.6
    return false
  }
  queueBreakaway(w, civ, faction.sort((a, b) => a - b), year)
  return true
}

/* Brink: Scatter. Up to three breakaways by angle around the capital, each of at least splitMin lights; the parent ends and keeps none. Too few lights for one: the parent ends and its lights are released. */
export function scatter(w: CivWorld, civ: Civ, year: number, cause: number): void {
  const rows = rowsOf(w, civ)
  const groups = Math.min(3, Math.floor(rows.length / CIV.splitMin))
  if (groups === 0) {
    endCiv(w, civ, year, cause)
    return
  }
  rows.sort((a, b) => a.ang - b.ang || a.light - b.light)
  const size = Math.floor(rows.length / groups)
  for (let g = 0; g < groups; g++) {
    const part = rows.slice(g * size, g === groups - 1 ? rows.length : (g + 1) * size).map((r) => r.light)
    queueBreakaway(w, civ, part, year)
  }
  endCiv(w, civ, year, cause)
}

import { CIV, KEY, SALT } from './config'
import { contact } from './contact'
import { between, unit } from './draws'
import { lightDist } from './graph'
import { LAUNCH_KIND, logLaunch } from './launches'
import type { Civ, CivWorld } from './types'
import { emit, isLive, pushKey } from './world'

/* Probes (design 2.5b): influence, not territory. A probe marks a live light in its maker's hue and never settles, adds share or bridges reach. Voyager-like probes go once, at the space-age home stage, to the nearest live lights. Self-replicating probes start at the starfaring leap; each arrival sends children to the nearest lights the maker neither holds nor has visited, each failing by a keyed draw and waiting a keyed build pause (the key records the year the probe leaves, after the pause), within the generation, mark and in-flight caps. A replicator at another civ's light opens contact. Arrivals are KEY.probe keys whose b packs (from + 1) * PACK + gen * 2 + kind; when the maker has ended, an arrival only lands (its marks faded with the maker); a light the maker settled meanwhile takes no mark. */

const VOYAGER = 0
const REPLICATOR = 1
const PACK = 16

function seenOf(w: CivWorld, maker: number): Set<number> {
  let seen = w.visited.get(maker)
  if (seen === undefined) {
    seen = new Set()
    w.visited.set(maker, seen)
  }
  return seen
}

/* The k nearest live lights to `from` the maker neither holds nor has visited, by (distance, index): one pass over the graph per launch, no per-step scan. */
function nearest(w: CivWorld, maker: number, from: number, k: number): number[] {
  if (k <= 0) {
    return []
  }
  const g = w.graph
  const seen = seenOf(w, maker)
  const best: { d: number; j: number }[] = []
  for (let j = 0; j < g.n; j++) {
    if (j === from || g.open[j] !== 1 || seen.has(j) || w.lights.owner[j] === maker) {
      continue
    }
    const d = lightDist(g, from, j)
    if (best.length === k && d >= best[k - 1].d) {
      continue
    }
    let at = best.length
    while (at > 0 && best[at - 1].d > d) {
      at--
    }
    best.splice(at, 0, { d, j })
    if (best.length > k) {
      best.pop()
    }
  }
  return best.map((b) => b.j)
}

function launch(w: CivWorld, civ: Civ, from: number, to: number, gen: number, kind: number, year: number, pause = 0): void {
  seenOf(w, civ.id).add(to)
  if (kind === REPLICATOR) {
    civ.probeFlight++
  }
  const speed = kind === REPLICATOR ? CIV.probeC : CIV.voyagerC
  const distance = (lightDist(w.graph, from, to) * CIV.pcPerUnit * CIV.lyPerPc) / speed
  const travel = Math.round(distance)
  const flight = Math.max(1, Math.round(pause + distance))
  const left = Math.max(year, year + flight - travel)
  pushKey(w, year + flight, KEY.probe, civ.id, to, (from + 1) * PACK + gen * 2 + kind, 0, left)
  logLaunch(w, civ.id, from, to, left, year + flight, kind === REPLICATOR ? LAUNCH_KIND.replicator : LAUNCH_KIND.voyager)
  emit(w, 'probeLaunch', civ.id, year, to, from)
}

/* The space-age home stage: probeVoyagers one-shot probes, once per civ. */
export function sendVoyagers(w: CivWorld, civ: Civ, year: number): void {
  if (civ.voyaged === 1) {
    return
  }
  civ.voyaged = 1
  for (const to of nearest(w, civ.id, civ.home, CIV.probeVoyagers)) {
    launch(w, civ, civ.home, to, 0, VOYAGER, year)
  }
}

function sendChildren(w: CivWorld, civ: Civ, from: number, gen: number, year: number): void {
  if (gen > CIV.probeGens) {
    return
  }
  nearest(w, civ.id, from, CIV.probeChildren).forEach((to, i) => {
    if (civ.probeFlight >= CIV.probeFlight || civ.probeMarks + civ.probeFlight >= CIV.probeMarks) {
      return
    }
    const salt = SALT.probe + (from * 8 + gen) * 4 + i
    if (unit(w.seed, civ.id, year, salt) < CIV.probeFail) {
      return
    }
    launch(w, civ, from, to, gen, REPLICATOR, year, between(w.seed, civ.id, year, salt + 2, CIV.probePause[0], CIV.probePause[1]))
  })
}

/* The starfaring leap (or an inward civ's later flight): the first replicators leave home, once per civ. */
export function startReplicating(w: CivWorld, civ: Civ, year: number): void {
  if (civ.replicating === 1) {
    return
  }
  civ.replicating = 1
  sendChildren(w, civ, civ.home, 1, year)
}

export function onProbe(w: CivWorld, civ: Civ, target: number, packed: number, year: number): void {
  const kind = packed % 2
  const gen = Math.floor(packed / 2) % (PACK / 2)
  const from = Math.floor(packed / PACK) - 1
  if (kind === REPLICATOR) {
    civ.probeFlight--
  }
  if (!isLive(civ) || w.graph.open[target] !== 1) {
    return
  }
  const owner = w.lights.owner[target]
  if (owner !== civ.id) {
    let marks = w.marks.get(civ.id)
    if (marks === undefined) {
      marks = []
      w.marks.set(civ.id, marks)
    }
    marks.push(target)
    emit(w, 'probeMark', civ.id, year, target, from)
  }
  if (kind === VOYAGER) {
    return
  }
  civ.probeMarks++
  if (owner >= 0 && owner !== civ.id) {
    contact(w, civ, w.civs[owner], year)
  }
  sendChildren(w, civ, target, gen + 1, year)
}

/* The maker ended: its marks fade; probes still in flight land without marking. */
export function fadeMarks(w: CivWorld, civ: Civ, year: number): void {
  for (const light of w.marks.get(civ.id) ?? []) {
    emit(w, 'probeFade', civ.id, year, light)
  }
  w.marks.delete(civ.id)
  w.visited.delete(civ.id)
}

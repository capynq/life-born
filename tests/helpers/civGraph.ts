import { stepOfYear } from '../../src/engine/civClock'
import { Rng } from '../../src/sim/rng'
import { KEY, STAGE, TP } from '../../src/systems/civ/config'
import { buildGraph, lightDist, richness, type LightGraph } from '../../src/systems/civ/graph'
import { queueFound } from '../../src/systems/civ/hooks'
import type { Civ, CivWorld } from '../../src/systems/civ/types'
import { claimLight, newCiv } from '../../src/systems/civ/world'

export const STEPS_PER_MIN = 1800

/* A synthetic big galaxy: an exponential disc (surface density ~ exp(-r / scale)) with two loose arms, richness from A11 with random belts, ringed giants, icy moons, metal-poor metals (median 0.5 Zsun) and mass. Median nearest-neighbour spacing about 16 units at the default scale and 2,000 lights. */
export function galaxyGraph(seed: number, n = 2000, scale = 170): LightGraph {
  const rng = new Rng(seed * 7919 + 13)
  const x: number[] = []
  const y: number[] = []
  const rich: number[] = []
  for (let i = 0; i < n; i++) {
    const r = -scale * Math.log(Math.max(1e-9, rng.next() * rng.next()))
    const arm = rng.next() < 0.5 ? 0 : Math.PI
    const theta = arm + r / (1.5 * scale) + rng.gaussian() * 0.6
    x.push(r * Math.cos(theta))
    y.push(r * Math.sin(theta))
    rich.push(
      richness({
        belts: rng.next() < 0.4 ? 1 : 0,
        giants: rng.next() < 0.3 ? 1 : 0,
        icyMoons: rng.next() < 0.3 ? 1 : 0,
        z: Math.exp(rng.gaussian() * 0.6) * 0.5,
        mass: rng.range(0.4, 1.6),
      }),
    )
  }
  return buildGraph({ x, y, rich })
}

/* `count` minds foundings spread from `fromMin` to `toMin` game-min, cumulative share ((t - from) / span)^1.6 (the design census shape: few by 45, a quarter by 60), on keyed lights, a quarter under ice. Each is queued at its year; call before advancing. */
export function foundingPlan(seed: number, graph: LightGraph, count = 100, fromMin = 33, toMin = 90): { light: number; slot: number; ice: boolean; step: number }[] {
  const rng = new Rng(seed * 104729 + 7)
  const plan: { light: number; slot: number; ice: boolean; step: number }[] = []
  for (let i = 0; i < count; i++) {
    const f = Math.pow((i + rng.next()) / count, 1 / 1.6)
    const step = Math.floor((fromMin + (toMin - fromMin) * f) * STEPS_PER_MIN)
    plan.push({ light: rng.int(0, graph.n), slot: rng.int(0, 3), ice: rng.next() < 0.25, step })
  }
  return plan.sort((a, b) => a.step - b.step)
}

export function queuePlan(w: CivWorld, plan: readonly { light: number; slot: number; ice: boolean; step: number }[], yearOf: (step: number) => number): void {
  for (const p of plan) {
    queueFound(w, { light: p.light, slot: p.slot, run: p.step, ice: p.ice }, yearOf(p.step))
  }
}

export function minuteOfYear(year: number): number {
  return stepOfYear(year) / STEPS_PER_MIN
}

/* Test-only: N starfaring civs on the given capitals (filter and leap behind them), every other light going to the nearest capital. No dusk key, so they live through a timing run. */
export function injectStarfaring(w: CivWorld, capitals: readonly number[], year: number): Civ[] {
  const civs = capitals.map((cap) => {
    const civ = newCiv(w, { home: cap, slot: 0, run: 0, ice: 0, galaxy: w.graph.galaxy[cap], born: year, stage: STAGE.starfaring, parent: -1 })
    civ.tpState[TP.filter] = 3
    civ.tpState[TP.leap] = 3
    civ.tpOutcome[TP.filter] = 0
    civ.tpOutcome[TP.leap] = 0
    civ.tpCount = 2
    civ.C = 0.55
    claimLight(w, civ, cap, year)
    return civ
  })
  for (let light = 0; light < w.graph.n; light++) {
    if (w.lights.owner[light] >= 0) {
      continue
    }
    let best = 0
    let bestD = Infinity
    capitals.forEach((cap, i) => {
      const d = lightDist(w.graph, cap, light)
      if (d < bestD) {
        best = i
        bestD = d
      }
    })
    claimLight(w, civs[best], light, year)
  }
  return civs
}

/* Hand-kept books against the table: each civ's light count, the link count, live capitals, ships bound (every inbound row has its settle key) and no breakaway born empty. Returns the faults found. */
export function checkBooks(w: CivWorld): string[] {
  const faults: string[] = []
  const t = w.lights
  const counts = new Map<number, number>()
  let links = 0
  for (let s = 0; s < t.count; s++) {
    counts.set(t.civ[s], (counts.get(t.civ[s]) ?? 0) + 1)
    if (t.slotOf[t.light[s]] !== s || t.owner[t.light[s]] !== t.civ[s]) {
      faults.push(`slot ${s}`)
    }
    for (let k = 0; k < 4; k++) {
      links += t.links[s * 4 + k] >= 0 ? 1 : 0
    }
  }
  if (links !== t.linkCount) {
    faults.push(`linkCount ${t.linkCount} != ${links}`)
  }
  let sum = 0
  for (const civ of w.civs) {
    const n = counts.get(civ.id) ?? 0
    sum += n
    if (n !== civ.lights) {
      faults.push(`civ ${civ.id} lights ${civ.lights} != ${n}`)
    }
    if (civ.stage !== STAGE.ended && civ.lights > 0 && t.owner[civ.capital] !== civ.id) {
      faults.push(`civ ${civ.id} capital ${civ.capital}`)
    }
  }
  if (sum !== t.count) {
    faults.push(`sum ${sum} != ${t.count}`)
  }
  const bound = new Set<string>()
  for (const row of w.heap.sorted()) {
    if (row[3] === KEY.settle) {
      bound.add(`${row[4]}:${row[6]}`)
    }
  }
  const queued = new Set<number>()
  for (let i = w.relabelHead; i < w.relabel.length; i += 3) {
    queued.add(w.relabel[i + 2])
  }
  for (let light = 0; light < w.graph.n; light++) {
    if (w.inbound[light] >= 0 && !bound.has(`${w.inbound[light]}:${light}`)) {
      faults.push(`inbound ${light} -> ${w.inbound[light]} has no ship`)
    }
  }
  for (const id of w.live) {
    const civ = w.civs[id]
    if (civ.stage === STAGE.starfaring && civ.peak === 0 && !queued.has(id)) {
      faults.push(`civ ${id} born empty`)
    }
  }
  return faults
}

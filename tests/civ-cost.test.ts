import { describe, expect, test } from 'bun:test'
import { appendFileSync } from 'node:fs'
import { yearOfStep } from '../src/engine/civClock'
import { Rng } from '../src/sim/rng'
import { KeyHeap } from '../src/systems/civ/heap'
import { civStride } from '../src/systems/civ/curve'
import { runKeys } from '../src/systems/civ/keys'
import { advanceSteps, commandPort, dispatch } from '../src/systems/civ/loop'
import { sendVoyagers, startReplicating } from '../src/systems/civ/probes'
import { civTier } from '../src/systems/civ/stars'
import { stepLights } from '../src/systems/civ/trade'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld, curveOf, drainRelabels } from '../src/systems/civ/world'
import { galaxyGraph, injectStarfaring, STEPS_PER_MIN } from './helpers/civGraph'

/* Timings are reported, not pinned: they fail under load. Set CIV_OUT to a file to collect the rows. Each figure is the minimum of three repetitions after a warm-up. */
function report(row: Record<string, number | string>): void {
  const line = JSON.stringify(row)
  console.log(line)
  const out = process.env.CIV_OUT
  if (out !== undefined) {
    appendFileSync(out, `${line}\n`)
  }
}

function minOf(reps: number, run: () => number): number {
  let best = Infinity
  for (let i = 0; i < reps; i++) {
    best = Math.min(best, run())
  }
  return best
}

const GRAPH = galaxyGraph(1)
const START = 45 * STEPS_PER_MIN

describe('civ model cost', () => {
  test('idle: no civs, 10,000 empty steps', () => {
    const w = createWorld(1, GRAPH, START)
    advanceSteps(w, 2000)
    const advanceUs = minOf(3, () => {
      const t0 = performance.now()
      advanceSteps(w, 10_000)
      return ((performance.now() - t0) * 1000) / 10_000
    })
    const clock = { civYear: yearOfStep(START), heap: new KeyHeap() }
    const port = commandPort(w)
    let step = START
    const run = (row: Float64Array): void => dispatch(w, row)
    const keysUs = minOf(3, () => {
      const t0 = performance.now()
      for (let i = 0; i < 10_000; i++) {
        runKeys(clock, yearOfStep(++step), port, run)
      }
      return ((performance.now() - t0) * 1000) / 10_000
    })
    report({ case: 'idle', advanceUsPerStep: +advanceUs.toFixed(4), runKeysUsPerStep: +keysUs.toFixed(4) })
    expect(advanceUs).toBeLessThan(20)
  }, 60_000)

  function setup(n: number): CivWorld {
    const w = createWorld(1, GRAPH, START)
    const rng = new Rng(77)
    const order = Array.from({ length: GRAPH.n }, (_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(0, i + 1)
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    injectStarfaring(w, order.slice(0, n), w.civYear)
    advanceSteps(w, 3200)
    return w
  }

  /* One step as advance runs it, timed in three parts: the keys before the step's year, the relabel batch and the step tier, the civ tier. */
  function timedSteps(w: CivWorld, steps: number): [number, number, number, number] {
    const port = commandPort(w)
    const run = (row: Float64Array): void => dispatch(w, row)
    let keys = 0
    let lights = 0
    let tier = 0
    let worst = 0
    for (let i = 0; i < steps; i++) {
      const stepYear = yearOfStep(w.step)
      const t0 = performance.now()
      runKeys(w, stepYear, port, run)
      const t1 = performance.now()
      drainRelabels(w, stepYear)
      stepLights(w, w.step, stepYear)
      const t2 = performance.now()
      const stride = civStride(w.live.length)
      for (let k = 0; k < w.live.length; ) {
        const id = w.live[k]
        const civ = w.civs[id]
        if ((w.step + civ.tierPhase) % stride === 0) {
          civTier(w, civ, stepYear, stride)
        }
        if (w.live[k] === id) {
          k++
        }
      }
      const t3 = performance.now()
      keys += t1 - t0
      lights += t2 - t1
      tier += t3 - t2
      worst = Math.max(worst, t3 - t0)
      w.step++
    }
    return [(keys * 1000) / steps, (lights * 1000) / steps, (tier * 1000) / steps, worst * 1000]
  }

  for (const n of [10, 50, 250]) {
    test(`${n} starfaring civs holding 2,000 lights`, () => {
      const w = setup(n)
      const steps = 1600
      let keysUs = Infinity
      let lightsUs = Infinity
      let tierUs = Infinity
      let worstUs = 0
      for (let rep = 0; rep < 3; rep++) {
        const [k, l, t, x] = timedSteps(w, steps)
        worstUs = Math.max(worstUs, x)
        keysUs = Math.min(keysUs, k)
        lightsUs = Math.min(lightsUs, l)
        tierUs = Math.min(tierUs, t)
      }
      const { p, c } = curveOf(w).get(w.lights.count, w.lights.linkCount)
      const live = Math.max(1, w.live.length)
      report({
        case: `civs ${n}`,
        live: w.live.length,
        lights: w.lights.count,
        links: w.lights.linkCount,
        p,
        c,
        lightsUsPerStep: +lightsUs.toFixed(3),
        usPerLightUpdate: +(lightsUs / (w.lights.count / p)).toFixed(4),
        tierUsPerStep: +tierUs.toFixed(3),
        keysUsPerStep: +keysUs.toFixed(3),
        usPerCivPerStep: +((tierUs + keysUs) / live).toFixed(4),
        totalUsPerStep: +(keysUs + lightsUs + tierUs).toFixed(3),
        worstStepUs: +worstUs.toFixed(1),
      })
      expect(keysUs + lightsUs + tierUs).toBeLessThan(2000)
    }, 120_000)
  }

  /* Probes (design 2.5b): every civ sends its Voyagers and starts replicating at once, the worst burst; the launch pass is folded into the first step. Each repetition starts from a fresh world. */
  for (const n of [10, 50, 250]) {
    test(`${n} starfaring civs, all probing at once`, () => {
      let worstUs = 0
      let stepUs = 0
      let launchUs = 0
      let makers = 0
      let totalUs = Infinity
      let marks = 0
      for (let rep = 0; rep < 3; rep++) {
        const w = setup(n)
        const t0 = performance.now()
        for (const id of w.live) {
          sendVoyagers(w, w.civs[id], w.civYear)
          startReplicating(w, w.civs[id], w.civYear)
        }
        const launch = (performance.now() - t0) * 1000
        const [k, l, t, x] = timedSteps(w, 1600)
        makers = w.live.length
        launchUs = Math.max(launchUs, launch)
        stepUs = Math.max(stepUs, x)
        worstUs = Math.max(worstUs, x, launch)
        totalUs = Math.min(totalUs, k + l + t)
        marks = [...w.marks.values()].reduce((sum, m) => sum + m.length, 0)
      }
      report({ case: `probes ${n}`, marks, launchUs: +launchUs.toFixed(1), launchUsPerCiv: +(launchUs / Math.max(1, makers)).toFixed(1), arrivalWorstStepUs: +stepUs.toFixed(1), totalUsPerStep: +totalUs.toFixed(3), worstStepUs: +worstUs.toFixed(1) })
      expect(totalUs).toBeLessThan(2000)
    }, 120_000)
  }
})

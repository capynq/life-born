import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { FIRST_YEAR, runYears, yearOfStep } from '../src/engine/civClock'
import { Region } from '../src/engine/region'
import { hash32, Rng } from '../src/sim/rng'
import { TP } from '../src/systems/civ/config'
import { coarsen, type LoadWeights } from '../src/systems/civ/curve'
import { civDigest } from '../src/systems/civ/digest'
import { KeyHeap } from '../src/systems/civ/heap'
import { queueFound } from '../src/systems/civ/hooks'
import { runKeys } from '../src/systems/civ/keys'
import { advance, enqueueCommand } from '../src/systems/civ/loop'
import { queueBreakaway } from '../src/systems/civ/split'
import { triggerTp } from '../src/systems/civ/turns'
import type { CivWorld } from '../src/systems/civ/types'
import { createWorld } from '../src/systems/civ/world'
import { foundingPlan, galaxyGraph, injectStarfaring, queuePlan, STEPS_PER_MIN } from './helpers/civGraph'
import { probeCivFeature } from './helpers/probeCivFeature'

const GRAPH = galaxyGraph(5, 600, 90)
const PLAN = foundingPlan(3, GRAPH, 24, 33, 45)
const START = 33 * STEPS_PER_MIN - 5
const END = yearOfStep(55 * STEPS_PER_MIN)

function scenario(seed = 3): CivWorld {
  const w = createWorld(seed, GRAPH, START)
  queuePlan(w, PLAN, yearOfStep)
  return w
}

function watchAll(w: CivWorld): void {
  for (const p of PLAN) {
    enqueueCommand(w, { type: 'civWatch', sysId: GRAPH.sys[p.light], slot: p.slot, on: true }, w.civYear)
  }
}

/* The TPs a plain run opens, to aim answers at in the runs that follow. */
function openedTps(): { civ: number; tp: number; year: number }[] {
  const w = scenario()
  const out: { civ: number; tp: number; year: number }[] = []
  w.sink = (kind, civ, year, a) => {
    if (kind === 'tpOpen' && out.length < 8) {
      out.push({ civ, tp: a, year })
    }
  }
  advance(w, END)
  return out
}

describe('civ model determinism', () => {
  test('the same inputs give the same digest', () => {
    const a = scenario()
    const b = scenario()
    advance(a, END)
    advance(b, END)
    expect(civDigest(a)).toBe(civDigest(b))
    expect(a.civs.length).toBeGreaterThan(10)
    expect(a.lights.count).toBeGreaterThan(0)
  }, 60_000)

  test('random chunking of runKeys and the step passes equals one run, answers included', () => {
    const answers = openedTps()
    expect(answers.length).toBeGreaterThan(3)
    const withAnswers = (): CivWorld => {
      const w = scenario()
      answers.forEach((t, i) => enqueueCommand(w, { type: 'civChoice', civ: t.civ, tp: t.tp, option: i % 2 }, t.year + 10 + i))
      return w
    }
    const one = withAnswers()
    advance(one, END)
    const rng = new Rng(11)
    const many = withAnswers()
    const spans = [1, 1000, 100_000, 10_000_000]
    let calls = 0
    while (many.civYear < END) {
      advance(many, Math.min(END, many.civYear + rng.int(1, spans[rng.int(0, spans.length)] + 1)))
      calls++
      if (rng.next() < 0.1) {
        advance(many, many.civYear)
      }
    }
    expect(calls).toBeGreaterThan(100)
    expect(civDigest(many)).toBe(civDigest(one))
  }, 120_000)

  test('a watched civ left unanswered gives the unwatched digest (the C1 pin)', () => {
    const plain = scenario()
    advance(plain, END)
    const watched = scenario()
    watchAll(watched)
    let asked = 0
    let letDecide = 0
    watched.sink = (kind, civ, year, a) => {
      if (kind === 'tpOpen') {
        asked = Math.max(asked, watched.asks.length)
        if (a % 2 === 0) {
          enqueueCommand(watched, { type: 'civChoice', civ, tp: a, option: -1 }, year + 5)
          letDecide++
        }
      }
    }
    advance(watched, END)
    expect(asked).toBeGreaterThan(0)
    expect(letDecide).toBeGreaterThan(0)
    expect(civDigest(watched)).toBe(civDigest(plain))
  }, 60_000)
})

describe('turning points', () => {
  function oneCiv(): { w: CivWorld; decided: [number, number][] } {
    const g = galaxyGraph(7, 300, 60)
    const w = createWorld(1, g, 0)
    const [civ] = injectStarfaring(w, [0], w.civYear)
    enqueueCommand(w, { type: 'civWatch', sysId: g.sys[civ.home], slot: 0, on: true }, w.civYear)
    const decided: [number, number][] = []
    w.sink = (kind, _civ, year, a) => {
      if (kind === 'tpDecide') {
        decided.push([a, year])
      }
    }
    advance(w, w.civYear + 10)
    return { w, decided }
  }

  test('a second turning point behind an open ask resolves at its own deadline', () => {
    const { w, decided } = oneCiv()
    const civ = w.civs[0]
    const first = w.civYear
    triggerTp(w, civ, TP.crisis, first)
    advance(w, first + 20)
    expect(w.asks.map((a) => a.tp)).toEqual([TP.crisis])
    const second = w.civYear
    triggerTp(w, civ, TP.shortage, second)
    advance(w, second + 2)
    expect(w.asks.map((a) => a.tp)).toEqual([TP.crisis, TP.shortage])
    advance(w, second + 200)
    expect(decided).toEqual([
      [TP.crisis, first + 1 + 60],
      [TP.shortage, second + 1 + 60],
    ])
    expect(w.asks).toEqual([])
  })

  test('an answer takes effect in its year and leaves the other open TP to its deadline', () => {
    const { w, decided } = oneCiv()
    const civ = w.civs[0]
    const first = w.civYear
    triggerTp(w, civ, TP.crisis, first)
    advance(w, first + 5)
    const second = w.civYear
    triggerTp(w, civ, TP.shortage, second)
    enqueueCommand(w, { type: 'civChoice', civ: 0, tp: TP.crisis, option: 0 }, first + 30)
    advance(w, second + 200)
    expect(decided).toEqual([
      [TP.crisis, first + 30],
      [TP.shortage, second + 61],
    ])
    expect(civ.tpOutcome[TP.crisis]).toBe(0)
  })

  test('each kind opens once: a used kind does not trigger again', () => {
    const { w } = oneCiv()
    const civ = w.civs[0]
    expect(triggerTp(w, civ, TP.crisis, w.civYear)).toBe(true)
    expect(triggerTp(w, civ, TP.crisis, w.civYear)).toBe(false)
    expect(civ.tpCount).toBe(3)
  })
})

describe('foundings and the key driver', () => {
  test('same-year foundings take ids by (kind, sysId, slot), whatever the queue order', () => {
    const g = galaxyGraph(3, 200, 50)
    const run = (reverse: boolean): number[][] => {
      const w = createWorld(1, g, 0)
      const [parent] = injectStarfaring(w, [0], 0)
      const year = w.civYear + 100
      const cluster = Array.from({ length: 12 }, (_, i) => 150 + i)
      const adds = [
        (): void => queueFound(w, { light: 50, slot: 1, run: 0, ice: false }, year),
        (): void => queueFound(w, { light: 7, slot: 0, run: 0, ice: false }, year),
        (): void => queueFound(w, { light: 50, slot: 0, run: 0, ice: true }, year),
        (): void => queueBreakaway(w, parent, cluster, year),
        (): void => queueFound(w, { light: 120, slot: 2, run: 0, ice: false }, year),
      ]
      for (const add of reverse ? [...adds].reverse() : adds) {
        add()
      }
      advance(w, year + 1)
      return w.civs.slice(1).map((c) => [g.sys[c.home], c.slot])
    }
    const forward = run(false)
    expect(run(true)).toEqual(forward)
    expect(forward.slice(0, 4)).toEqual([
      [7, 0],
      [50, 0],
      [50, 1],
      [120, 2],
    ])
    expect(forward[4][1]).toBe(-1)
  })

  test('runKeys equals runYears on the probe: same commands, same keys, same years', () => {
    const drive = (keyed: boolean): string[] => {
      const region = new Region(9, GAME_SIM).install(probeCivFeature())
      while (region.steps < 3) {
        region.step()
      }
      region.startEpoch()
      const base = FIRST_YEAR
      for (const [at, option] of [
        [base + 40, 3],
        [base + 40, 5],
        [base + 977, 8],
        [base + 15_000, 2],
      ]) {
        region.enqueueAt({ type: 'probeChoice', option }, at)
      }
      const heap = new KeyHeap()
      let seq = 0
      for (const at of [base + 5, base + 40, base + 40, base + 3_000, base + 19_999]) {
        heap.push(at, 0, seq++, 1, at % 7, 0, 0)
      }
      const log: string[] = []
      const clock = { civYear: base, heap }
      const handle = (row: Float64Array): void => {
        log.push(`key ${row[0]} ${row[2]} ${clock.civYear}`)
        const h = hash32(row[0], row[2]) % 4
        if (h === 0 && row[2] < 40) {
          heap.push(clock.civYear, 0, seq++, 1, 0, 0, 0)
        } else if (h === 1 && row[2] < 40) {
          heap.push(clock.civYear + 1 + (h % 3) * 500, 0, seq++, 1, 0, 0, 0)
        }
      }
      const port = {
        nextCommandYear: (): number => region.nextCommandYear(),
        applyCommandsAt: (y: number): number => {
          const n = region.applyCommandsAt(y)
          if (n > 0) {
            log.push(`cmd ${y} ${n}`)
          }
          return n
        },
      }
      const to = base + 20_000
      if (keyed) {
        runKeys(clock, to, port, handle)
      } else {
        runYears(port as unknown as Region, clock, to, (y) => {
          while (heap.peekYear() <= y) {
            const row = new Float64Array(7)
            heap.pop(row)
            handle(row)
          }
        })
      }
      log.push(`end ${clock.civYear} ${heap.size}`)
      return log
    }
    const walked = drive(false)
    expect(drive(true)).toEqual(walked)
    expect(walked.filter((line) => line.startsWith('cmd')).length).toBe(3)
  })
})

describe('the LB-29 coarsening curve', () => {
  const table: [string, LoadWeights, number, [number, number][]][] = [
    ['typed K=4', { light: 7, link: 1.5, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 4, [[1, 4], [1, 4], [1, 4], [1, 6], [3, 4]]],
    ['typed K=8', { light: 7, link: 1.5, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 8, [[1, 4], [1, 4], [1, 4], [1, 12], [3, 8]]],
    ['heavy K=4', { light: 13, link: 3, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 4, [[1, 4], [1, 4], [1, 4], [3, 4], [5, 9]]],
    ['heavy K=8', { light: 13, link: 3, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 8, [[1, 4], [1, 4], [1, 8], [3, 7], [5, 18]]],
    ['design low K=4', { light: 20, link: 10, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 4, [[1, 4], [1, 4], [2, 7], [4, 14], [7, 35]]],
    ['design high K=4', { light: 40, link: 30, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 }, 4, [[1, 4], [2, 6], [4, 20], [7, 53], [14, 105]]],
  ]
  for (const [name, weights, k, row] of table) {
    test(`p / c match trade-scope section 8: ${name}`, () => {
      const got = [100, 200, 500, 1000, 2000].map((n) => {
        const { p, c } = coarsen(n, n * k, weights)
        return [p, c]
      })
      expect(got).toEqual(row)
    })
  }
})

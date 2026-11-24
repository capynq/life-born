import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { civDraw, FIRST_YEAR, stepOfYear, YEAR_STEP_DEN, YEAR_STEP_NUM, yearOfStep } from '../src/engine/civClock'
import type { StampedCommand } from '../src/engine/commands'
import { Region } from '../src/engine/region'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { bodyStateHash } from '../src/sim/stateHash'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { probeCivFeature, probeHash, type ProbeEvent } from './helpers/probeCivFeature'

const BEFORE = 3
const TOTAL = 15
const CHOICES: [number, number][] = [
  [yearOfStep(6) + 10_000, 3],
  [yearOfStep(9), 8],
  [yearOfStep(9), 9],
  [yearOfStep(4) + 5, 4],
]

function makeRegion(seed: number, bodies = true, trace?: (kind: ProbeEvent, year: number) => void): Region {
  const region = new Region(seed, GAME_SIM)
  if (bodies) {
    const rng = new Rng(seed)
    for (let i = 0; i < 24; i++) {
      region.addBody({ kind: Kind.Dust, x: rng.range(-60, 60), y: rng.range(-60, 60), vx: rng.range(-1, 1), vy: rng.range(-1, 1), mass: rng.range(1, 4) })
    }
  }
  return region.install(probeCivFeature({ trace }))
}

function startEpoch(region: Region, queued = true): void {
  while (region.steps < BEFORE) {
    region.step()
  }
  region.startEpoch()
  if (queued) {
    for (const [year, option] of CHOICES) {
      region.enqueueAt({ type: 'probeChoice', option }, year)
    }
  }
}

function paceWithin(region: Region, rng: Rng): void {
  const civ = region.civ!
  const limit = civ.yearAt(region.steps + 1)
  if (limit === null) {
    return
  }
  const cuts: number[] = []
  for (let i = rng.int(0, 5); i > 0; i--) {
    cuts.push(Math.floor(rng.range(civ.year(), limit)))
  }
  cuts.sort((a, b) => a - b)
  for (const cut of cuts) {
    civ.runTo(cut)
  }
  if (rng.next() < 0.2) {
    civ.runTo(Infinity)
  }
}

function stepTo(region: Region, target: number, rng?: Rng): void {
  while (region.steps < target) {
    if (rng !== undefined) {
      paceWithin(region, rng)
    }
    region.step()
  }
}

function settled(region: Region): string {
  region.civ!.runTo(Infinity)
  return `${region.steps}|${bodyStateHash(region.bodies)}|${probeHash(region)}`
}

describe('the year key', () => {
  test('is an integer function of the step count, 2.5 Myr per 27 steps', () => {
    expect(yearOfStep(0)).toBe(0)
    expect(yearOfStep(27)).toBe(2_500_000)
    expect(yearOfStep(1)).toBe(92_592)
    expect(FIRST_YEAR).toBe(92_592)
    expect(YEAR_STEP_NUM / YEAR_STEP_DEN).toBeCloseTo(GAME_SIM.dt * YEARS_PER_GAME_SECOND, 6)
    expect(yearOfStep(150_000)).toBe(Number((150_000n * 2_500_000n) / 27n))
    for (let n = 0; n < 5000; n++) {
      const gap = yearOfStep(n + 1) - yearOfStep(n)
      expect(gap === 92_592 || gap === 92_593).toBe(true)
    }
  })

  test('stepOfYear inverts it at every boundary', () => {
    for (let n = 0; n < 3000; n++) {
      const y = yearOfStep(n)
      expect(stepOfYear(y)).toBe(n)
      expect(stepOfYear(yearOfStep(n + 1) - 1)).toBe(n)
      if (n > 0) {
        expect(stepOfYear(y - 1)).toBe(n - 1)
      }
    }
    expect(stepOfYear(yearOfStep(150_000))).toBe(150_000)
  })

  test('a draw depends on its arguments only, including the high word of the year', () => {
    const a = civDraw(5, 2, 1_000_000, 3)
    expect(civDraw(5, 2, 1_000_000, 3)).toBe(a)
    expect(civDraw(5, 2, 1_000_001, 3)).not.toBe(a)
    expect(civDraw(5, 3, 1_000_000, 3)).not.toBe(a)
    expect(civDraw(5, 2, 1_000_000, 4)).not.toBe(a)
    expect(civDraw(5, 2, 1_000_000 + 2 ** 32, 3)).not.toBe(a)
  })
})

describe('the civ loop on a region', () => {
  test('paced equals unpaced under random chunking of runTo with step() interleaved', () => {
    const plain = makeRegion(3)
    startEpoch(plain)
    stepTo(plain, TOTAL)
    const expected = settled(plain)
    expect(plain.commandLog.filter((entry) => entry.year !== undefined)).toHaveLength(CHOICES.length)
    expect(probeHash(plain)).not.toContain(':0:0')
    for (const chunkSeed of [1, 2, 3, 4, 5]) {
      const paced = makeRegion(3)
      startEpoch(paced)
      stepTo(paced, TOTAL, new Rng(chunkSeed))
      expect(settled(paced)).toBe(expected)
    }
  })

  test('the civ loop does not run before the epoch begins and never runs past the state the region holds', () => {
    const region = makeRegion(3)
    stepTo(region, BEFORE)
    region.civ!.runTo(1e9)
    expect(region.civ!.year()).toBe(0)
    region.startEpoch()
    expect(region.civ!.year()).toBe(FIRST_YEAR)
    region.civ!.runTo(1e9)
    expect(region.civ!.year()).toBe(FIRST_YEAR)
    region.step()
    region.civ!.runTo(1e9)
    expect(region.civ!.year()).toBe(yearOfStep(2))
    region.civ!.runTo(1e9)
    expect(region.civ!.year()).toBe(yearOfStep(2))
    region.civ!.runTo(5)
    expect(region.civ!.year()).toBe(yearOfStep(2))
  })

  test('events land in year order: the step landing, then the commands of that year in arrival order, then the tick', () => {
    const events: [ProbeEvent, number][] = []
    const region = makeRegion(3, true, (kind, year) => events.push([kind, year]))
    startEpoch(region, false)
    region.enqueueAt({ type: 'probeChoice', option: 21 }, yearOfStep(5) + 7)
    region.enqueueAt({ type: 'probeChoice', option: 22 }, yearOfStep(4))
    region.enqueueAt({ type: 'probeChoice', option: 23 }, yearOfStep(5) + 7)
    region.enqueueAt({ type: 'probeChoice', option: 24 }, yearOfStep(4))
    stepTo(region, BEFORE + 8)
    region.civ!.runTo(Infinity)
    const rank = { step: 0, cmd: 1, tick: 2 }
    for (let i = 1; i < events.length; i++) {
      const [kind, year] = events[i]
      const [lastKind, lastYear] = events[i - 1]
      expect(year > lastYear || (year === lastYear && rank[kind] >= rank[lastKind])).toBe(true)
    }
    const ticks = events.filter(([kind]) => kind === 'tick').map(([, year]) => year)
    expect(ticks[0]).toBe(FIRST_YEAR)
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i]).toBe(ticks[i - 1] + 1)
    }
    expect(ticks[ticks.length - 1]).toBe(yearOfStep(9) - 1)
    const landings = events.filter(([kind]) => kind === 'step').map(([, year]) => year)
    expect(landings).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(yearOfStep))
    const at = (kind: ProbeEvent, year: number): number => events.findIndex(([k, y]) => k === kind && y === year)
    expect(at('step', yearOfStep(4))).toBeLessThan(at('cmd', yearOfStep(4)))
    expect(at('cmd', yearOfStep(4))).toBeLessThan(at('tick', yearOfStep(4)))
    const options = region.commandLog.map((entry) => (entry.command as { option: number }).option)
    expect(options).toEqual([22, 24, 21, 23])
    expect(region.commandLog.map((entry) => entry.year)).toEqual([yearOfStep(4), yearOfStep(4), yearOfStep(5) + 7, yearOfStep(5) + 7])
  })

  test('step-keyed entries keep their shape: no year, applied at a step start, and old logs replay unchanged', () => {
    const a = makeRegion(3)
    startEpoch(a, false)
    stepTo(a, BEFORE + 2)
    a.enqueue({ type: 'probeChoice', option: 6 })
    stepTo(a, BEFORE + 6)
    expect(a.commandLog).toHaveLength(1)
    expect(Object.keys(a.commandLog[0])).toEqual(['step', 'command'])
    expect(a.commandLog[0].step).toBe(BEFORE + 2)
    const expected = settled(a)

    const b = makeRegion(3)
    startEpoch(b, false)
    const oldLog: StampedCommand[] = [{ step: BEFORE + 2, command: { type: 'probeChoice', option: 6 } }]
    b.scheduleCommands(oldLog)
    stepTo(b, BEFORE + 6)
    expect(settled(b)).toBe(expected)
  })

  test('applyDueCommands leaves a year-keyed entry to the civ loop even when its step is due', () => {
    const region = makeRegion(3)
    startEpoch(region, false)
    region.enqueueAt({ type: 'probeChoice', option: 2 }, yearOfStep(8))
    stepTo(region, BEFORE + 3)
    expect(region.commandLog).toHaveLength(0)
    expect(region.nextCommandYear()).toBe(yearOfStep(8))
    stepTo(region, BEFORE + 8)
    expect(region.commandLog).toHaveLength(0)
    stepTo(region, BEFORE + 9)
    expect(region.commandLog).toHaveLength(1)
    expect(region.nextCommandYear()).toBe(Infinity)
  })

  test('a year already ticked is stamped at the next tick, and enqueueAt needs a civ loop', () => {
    const region = makeRegion(3)
    startEpoch(region, false)
    stepTo(region, BEFORE + 3)
    region.civ!.runTo(Infinity)
    const now = region.civ!.year()
    region.enqueueAt({ type: 'probeChoice', option: 1 }, 10)
    stepTo(region, BEFORE + 5)
    expect(region.commandLog).toHaveLength(1)
    expect(region.commandLog[0].year).toBe(now)
    expect(() => new Region(1, GAME_SIM).enqueueAt({ type: 'probeChoice', option: 1 }, 5)).toThrow(/civ loop/)
  })

  test('the log limit keeps the newest entries', () => {
    const region = makeRegion(3)
    startEpoch(region, false)
    region.limitLog(2)
    for (let k = 0; k < 5; k++) {
      region.enqueueAt({ type: 'probeChoice', option: k }, yearOfStep(3 + k))
    }
    stepTo(region, BEFORE + 8)
    region.civ!.runTo(Infinity)
    expect(region.commandLog.map((entry) => (entry.command as { option: number }).option)).toEqual([3, 4])
  })
})

describe('resume mid-year', () => {
  test('a snapshot with a pending year-keyed choice equals the uninterrupted run and a replay of the command log', () => {
    const straight = makeRegion(3)
    startEpoch(straight)
    stepTo(straight, TOTAL, new Rng(11))
    const expected = settled(straight)
    expect(straight.commandLog.filter((entry) => entry.year !== undefined)).toHaveLength(CHOICES.length)

    const live = makeRegion(3)
    startEpoch(live)
    stepTo(live, BEFORE + 4, new Rng(12))
    const mid = yearOfStep(4) + 40_000
    live.civ!.runTo(mid)
    expect(live.civ!.year()).toBe(mid)
    expect(live.nextCommandYear()).toBeLessThan(Infinity)
    expect(live.commandLog.length).toBeGreaterThan(0)
    const snapshot = structuredClone(live.snapshot())
    stepTo(live, TOTAL, new Rng(13))
    expect(settled(live)).toBe(expected)

    const resumed = makeRegion(999, false)
    resumed.restore(snapshot)
    expect(resumed.civ!.year()).toBe(mid)
    expect(resumed.nextCommandYear()).toBeLessThan(Infinity)
    stepTo(resumed, TOTAL, new Rng(14))
    expect(settled(resumed)).toBe(expected)

    const replayed = makeRegion(3)
    stepTo(replayed, BEFORE)
    replayed.startEpoch()
    replayed.scheduleCommands(straight.commandLog)
    stepTo(replayed, TOTAL)
    expect(settled(replayed)).toBe(expected)
  })

  test('the probe hash catches a dead civ loop: bodies alone would not', () => {
    const a = makeRegion(3)
    startEpoch(a, false)
    stepTo(a, TOTAL)
    const b = makeRegion(3)
    startEpoch(b)
    stepTo(b, TOTAL)
    expect(bodyStateHash(a.bodies)).toBe(bodyStateHash(b.bodies))
    expect(settled(a)).not.toBe(settled(b))
  })
})

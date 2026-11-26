import { describe, expect, test } from 'bun:test'
import { LIFE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { IMPACT_FLOOR, effectiveSpec, hazardRow, lifeTierOf } from '../src/systems/bombardment'
import { ageHost, habitabilityLight, slotMode, summarizeSystem, type SlotMode } from '../src/systems/habitability'
import {
  LIFE_CAUSE,
  clockBetween,
  clockSolve,
  habitableUntil,
  ladderOf,
  lifeDigest,
  lifeDraw,
  lifeImpact,
  lifeWorld,
  mergerReset,
  mindsFloorAt,
  needOf,
  nextRung,
  openLife,
  passesRung,
  shiftMode,
  stalled,
  stepLadder,
  type LifeRecord,
  type LifeSlot,
  type LifeWorld,
} from '../src/systems/life'
import { systemOfStar } from '../src/systems/seed'
import { lifetimeOfMass } from '../src/systems/star'

const SEED = 7

function worldOf(sysId: number, over: Partial<LifeWorld> = {}): LifeWorld {
  return { seed: SEED, sysId, a0: 30, w: 1, locked: false, flareFrom: LIFE.flareAge, ...over }
}

function entryOf(mode: SlotMode, over: Partial<LifeSlot> = {}): LifeSlot {
  return { ...openLife(0, mode, 0), ...over }
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

function passesAll(sysId: number, mode: SlotMode): boolean {
  const entry = entryOf(mode)
  return ladderOf(mode).every((step) => passesRung(worldOf(sysId), entry, step))
}

function firstWorld(mode: SlotMode, accept: (sysId: number) => boolean = () => true): number {
  for (let sysId = 1; sysId < 5000; sysId++) {
    if (passesAll(sysId, mode) && accept(sysId)) {
      return sysId
    }
  }
  throw new Error('no world passes every rung')
}

describe('the draws', () => {
  test('are in (0, 1), uniform enough, and keyed by their inputs alone', () => {
    const draws = Array.from({ length: 4000 }, (_, k) => lifeDraw(SEED, k + 1, 2, 3, 0, 1))
    expect(Math.min(...draws)).toBeGreaterThan(0)
    expect(Math.max(...draws)).toBeLessThan(1)
    expect(draws.reduce((s, x) => s + x, 0) / draws.length).toBeCloseTo(0.5, 1)
    expect(lifeDraw(SEED, 5, 2, 3, 0, 1)).toBe(lifeDraw(SEED, 5, 2, 3, 0, 1))
    const neighbours = [lifeDraw(SEED + 1, 5, 2, 3, 0, 1), lifeDraw(SEED, 6, 2, 3, 0, 1), lifeDraw(SEED, 5, 3, 3, 0, 1), lifeDraw(SEED, 5, 2, 4, 0, 1), lifeDraw(SEED, 5, 2, 3, 1, 1), lifeDraw(SEED, 5, 2, 3, 0, 2)]
    expect(new Set([lifeDraw(SEED, 5, 2, 3, 0, 1), ...neighbours]).size).toBe(7)
  })

  test('need and pass do not depend on grouping: other slots, call order, banked time or the spell', () => {
    const world = worldOf(41)
    const steps = ladderOf(1)
    const alone = steps.map((step): [number, boolean] => [needOf(world, entryOf(1, { slot: 3 }), step), passesRung(world, entryOf(1, { slot: 3 }), step)])
    const crowded = steps.map((step): [number, boolean] => {
      for (let slot = 0; slot < 8; slot++) {
        needOf(world, entryOf(1, { slot }), step)
        passesRung(world, entryOf(1, { slot }), step)
      }
      return [needOf(world, entryOf(1, { slot: 3, banked: 55, since: 9, run: 4, rung: 2 }), step), passesRung(world, entryOf(1, { slot: 3, banked: 55, since: 9, run: 4, rung: 2 }), step)]
    })
    expect(crowded).toEqual(alone)
    const reversed = [...steps].reverse().map((step) => needOf(world, entryOf(1, { slot: 3 }), step))
    expect(reversed.reverse()).toEqual(alone.map(([need]) => need))
  })

  test('a setback or a nudge re-rolls: tries and nudges salt the draws', () => {
    const step = LIFE.surface[1]
    const base = needOf(worldOf(9), entryOf(1), step)
    expect(needOf(worldOf(9), entryOf(1, { tries: 1 }), step)).not.toBe(base)
    expect(needOf(worldOf(9), entryOf(1, { nudges: 1 }), step)).not.toBe(base)
    const rates = [0, 1].map((tries) => Array.from({ length: 3000 }, (_, k) => passesRung(worldOf(k + 1), entryOf(1, { tries }), step)).filter(Boolean).length / 3000)
    for (const rate of rates) {
      expect(Math.abs(rate - step.pass)).toBeLessThan(0.02)
    }
  })

  test('the pass chances are the table: always for rung 1 and 3, M on the surface, M times I under ice', () => {
    const rate = (mode: SlotMode, rung: number): number => {
      const step = ladderOf(mode).find((r) => r.rung === rung)!
      return Array.from({ length: 6000 }, (_, k) => passesRung(worldOf(k + 1), entryOf(mode), step)).filter(Boolean).length / 6000
    }
    expect(rate(1, 1)).toBe(1)
    expect(rate(1, 3)).toBe(1)
    expect(Math.abs(rate(1, 7) - LIFE.mindsPass)).toBeLessThan(0.015)
    expect(Math.abs(rate(2, 7) - LIFE.mindsPass * LIFE.iceMindsFactor)).toBeLessThan(0.015)
    expect(Math.abs(rate(2, 4) - 0.3)).toBeLessThan(0.015)
  })
})

describe('the table', () => {
  test('is the section-12 pick', () => {
    expect(LIFE.surface.map((r) => [r.rung, r.build, r.mean, r.pass])).toEqual([
      [1, 0, 180, 1],
      [2, 90, 230, 0.95],
      [3, 110, 36, 1],
      [4, 70, 110, 0.85],
      [5, 180, 270, 0.9],
      [6, 18, 18, 0.95],
      [7, 70, 90, 0.92],
    ])
    expect(LIFE.ice.map((r) => [r.rung, r.build, r.mean])).toEqual([
      [1, 0, 360],
      [4, 180, 540],
      [5, 180, 720],
      [7, 180, 360],
    ])
    expect(LIFE.ice[3].pass).toBeCloseTo(0.92 * 0.65, 12)
    expect([LIFE.mindsFloor, LIFE.mindsFloorJitter, LIFE.lockSlow, LIFE.flareAge, LIFE.deepSurvive, LIFE.clockDelta]).toEqual([1800, 0.15, 1.5, 360, 0.85, 3.6])
  })

  test('each rung needs build + mean x ln 2 at the median', () => {
    for (const mode of [1, 2] as const) {
      for (const step of ladderOf(mode)) {
        const needs = Array.from({ length: 6000 }, (_, k) => needOf(worldOf(k + 1), entryOf(mode), step))
        const expected = step.build + step.mean * Math.LN2
        expect(Math.abs(median(needs) / expected - 1)).toBeLessThan(0.06)
        expect(Math.min(...needs)).toBeGreaterThanOrEqual(step.build)
      }
    }
  })

  test('cumulative minds medians: about 23.3 game-min on the surface, 38.9 under ice, 1.5 times that on a locked world', () => {
    const cumulative = (mode: SlotMode, locked: boolean): number => {
      const totals = Array.from({ length: 6000 }, (_, k) => ladderOf(mode).reduce((sum, step) => sum + needOf(worldOf(k + 1, { locked }), entryOf(mode), step), 0))
      return median(totals) / 60
    }
    expect(Math.abs(cumulative(1, false) - 23.3)).toBeLessThan(0.8)
    expect(Math.abs(cumulative(2, false) - 38.9)).toBeLessThan(1.2)
    expect(Math.abs(cumulative(1, true) / cumulative(1, false) - 1.5)).toBeLessThan(0.001)
    expect(cumulative(2, true)).toBeCloseTo(cumulative(2, false), 9)
  })

  test('the ice ladder skips rungs 2, 3 and 6', () => {
    expect(ladderOf(2).map((r) => r.rung)).toEqual([1, 4, 5, 7])
    expect(ladderOf(1).map((r) => r.rung)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect([0, 1, 4, 5].map((rung) => nextRung(2, rung)?.rung)).toEqual([1, 4, 5, 7])
    expect(nextRung(2, 7)).toBeUndefined()
    const sysId = firstWorld(2)
    const world = worldOf(sysId)
    let entry = entryOf(2)
    const seen: number[] = [0]
    for (let t = 1; t <= 14000; t++) {
      entry = stepLadder(entry, world, t - 1, t)
      if (entry.rung !== seen[seen.length - 1]) {
        seen.push(entry.rung)
      }
    }
    expect(seen).toEqual([0, 1, 4, 5, 7])
  })

  test('the surface ladder climbs every rung in order', () => {
    const sysId = firstWorld(1)
    const world = worldOf(sysId)
    let entry = entryOf(1)
    const seen: number[] = [0]
    for (let t = 1; t <= 6000; t++) {
      entry = stepLadder(entry, world, t - 1, t)
      if (entry.rung !== seen[seen.length - 1]) {
        seen.push(entry.rung)
      }
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })
})

describe('the ladder step', () => {
  function replay(entry: LifeSlot, world: LifeWorld, to: number, chunk: number): LifeSlot {
    let at = 0
    let current = entry
    while (at < to) {
      const next = Math.min(to, at + chunk)
      current = stepLadder(current, world, at, next)
      at = next
    }
    return current
  }

  test('a 1 Hz replay equals one long step: rung and tries exactly, banked time to rounding', () => {
    let minds = 0
    let rungs = new Set<number>()
    for (let k = 1; k <= 90; k++) {
      const mode = (k % 3 === 0 ? 2 : 1) as SlotMode
      const world = worldOf(k, { locked: k % 5 === 0, w: k % 7 === 0 ? 0 : 0.5 + (k % 4) / 2 })
      for (const to of [900, 2300, 2900]) {
        const long = stepLadder(entryOf(mode), world, 0, to)
        const fine = replay(entryOf(mode), world, to, 1)
        const coarse = replay(entryOf(mode), world, to, 7)
        for (const other of [fine, coarse]) {
          expect(other.rung).toBe(long.rung)
          expect(other.tries).toBe(long.tries)
          expect(Math.abs(other.banked - long.banked)).toBeLessThan(1e-6)
        }
        rungs.add(long.rung)
        if (long.rung === 7) {
          minds++
        }
      }
    }
    expect(minds).toBeGreaterThan(5)
    expect(rungs.size).toBeGreaterThan(4)
  })

  test('a long step crossing the flare wait and the minds floor still matches the ticks', () => {
    const sysId = firstWorld(1)
    const world = worldOf(sysId, { locked: true, a0: 0, w: 0 })
    const long = stepLadder(entryOf(1), world, 0, 5000)
    expect(replay(entryOf(1), world, 5000, 1).rung).toBe(long.rung)
    const early = stepLadder(entryOf(1), world, 0, LIFE.flareAge)
    expect(early.rung).toBeLessThanOrEqual(1)
    expect(early.banked).toBe(0)
    expect(stepLadder(entryOf(1), worldOf(sysId, { a0: 0, w: 0 }), 0, LIFE.flareAge).rung).toBeGreaterThanOrEqual(early.rung)
  })

  test('a stalled world banks nothing and a lethal setback re-rolls it', () => {
    let sysId = 1
    while (passesRung(worldOf(sysId), entryOf(1), LIFE.surface[1])) {
      sysId++
    }
    const world = worldOf(sysId)
    const entry = stepLadder(entryOf(1), world, 0, 4000)
    expect(entry.rung).toBe(1)
    expect(stalled(entry, world)).toBe(true)
    expect(entry.banked).toBe(0)
    const redrawn = lifeImpact(entry, world, 4, 10)
    expect(redrawn.tries).toBe(1)
    expect(stalled(redrawn, world)).toBe(!passesRung(world, redrawn, LIFE.surface[1]))
  })

  test('mode 0 and an empty interval change nothing', () => {
    const closed = shiftMode(entryOf(1, { rung: 3 }), 0, 100)
    expect(stepLadder(closed, worldOf(5), 0, 1000)).toBe(closed)
    const entry = entryOf(1)
    expect(stepLadder(entry, worldOf(5), 50, 50)).toBe(entry)
  })
})

describe('the minds floor', () => {
  test('is 1,800 game-s after the start of the run with a keyed jitter of 15% and nothing else in its key', () => {
    const offsets = Array.from({ length: 600 }, (_, k) => mindsFloorAt(worldOf(k + 1), entryOf(1, { run: 1000 })) - 1000)
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(1800 * 0.85)
    expect(Math.max(...offsets)).toBeLessThanOrEqual(1800 * 1.15)
    expect(Math.min(...offsets)).toBeLessThan(1600)
    expect(Math.max(...offsets)).toBeGreaterThan(2000)
    expect(Math.abs(median(offsets) - 1800)).toBeLessThan(40)
    const base = mindsFloorAt(worldOf(12), entryOf(1, { run: 50 }))
    expect(mindsFloorAt(worldOf(12), entryOf(2, { run: 50, tries: 4, nudges: 2, rung: 5, banked: 9, since: 700 }))).toBe(base)
    expect(mindsFloorAt(worldOf(12), entryOf(1, { run: 50, slot: 1 }))).not.toBe(base)
  })

  test('minds never come before the floor, and arrive at it when they were earned sooner', () => {
    let waited = 0
    for (let k = 1; k <= 400; k++) {
      const world = worldOf(k, { a0: 0, w: 0 })
      const floorAt = mindsFloorAt(world, entryOf(1))
      expect(stepLadder(entryOf(1), world, 0, floorAt - 1e-6).rung).toBeLessThan(7)
      const at = stepLadder(entryOf(1), world, 0, floorAt - 1)
      const after = stepLadder(entryOf(1), world, 0, floorAt + 1)
      if (at.rung === 6 && at.banked === needOf(world, at, LIFE.surface[6])) {
        waited++
        expect(after.rung).toBe(7)
        const wait = at.banked
        expect(wait).toBeGreaterThan(0)
        expect(stepLadder(at, world, floorAt - 1, floorAt - 0.5).rung).toBe(6)
        expect(stepLadder(at, world, floorAt - 1, floorAt + 1).rung).toBe(7)
        const knocked = lifeImpact(at, world, 4, 3)
        expect(stepLadder(knocked, world, floorAt - 1, floorAt + 1).rung).toBeLessThan(7)
        expect(knocked.banked).toBe(0)
      }
    }
    expect(waited).toBeGreaterThan(5)
  })
})

describe('spells, runs and breaks', () => {
  test('the continuous-run start survives a surface and ice switch and a sterilising hit; a spell end resets it', () => {
    const world = worldOf(77)
    let entry = openLife(2, 1, 100)
    const floor = mindsFloorAt(world, entry)
    entry = { ...entry, rung: 5, banked: 40 }
    const ice = shiftMode(entry, 2, 500)
    expect(ice).toMatchObject({ mode: 2, since: 500, run: 100, rung: 1, banked: 0, tries: 1 })
    expect(mindsFloorAt(world, ice)).toBe(floor)
    const back = shiftMode(ice, 1, 700)
    expect(back).toMatchObject({ mode: 1, since: 700, run: 100, tries: 2 })
    const hit = lifeImpact(back, world, 4, 900)
    expect(hit.run).toBe(100)
    expect(mindsFloorAt(world, hit)).toBe(floor)
    const ended = shiftMode(hit, 0, 1000, LIFE_CAUSE.impact)
    expect(ended).toMatchObject({ mode: 0, rung: 0, banked: 0, endedAt: 1000, cause: LIFE_CAUSE.impact, run: 100 })
    const reopened = shiftMode(ended, 1, 1500)
    expect(reopened).toMatchObject({ mode: 1, since: 1500, run: 1500, endedAt: 1000 })
    expect(mindsFloorAt(world, reopened)).toBe(floor + 1400)
    expect(shiftMode(reopened, 1, 1600)).toBe(reopened)
  })

  test('a star merger ends every open spell with cause merger and leaves a record with no life alone', () => {
    const life = [entryOf(1, { slot: 0, rung: 4 }), entryOf(2, { slot: 2, rung: 1 }), entryOf(0, { slot: 5 })]
    const reset = mergerReset(life, 640)!
    expect(reset.map((e) => [e.mode, e.rung, e.cause])).toEqual([
      [0, 0, LIFE_CAUSE.merger],
      [0, 0, LIFE_CAUSE.merger],
      [0, 0, LIFE_CAUSE.none],
    ])
    expect(reset[0].endedAt).toBe(640)
    expect(reset[2].endedAt).toBe(-1)
    expect(mergerReset(undefined, 640)).toBeUndefined()
    expect(mergerReset([], 640)).toEqual([])
  })
})

describe('impact grades', () => {
  const world = worldOf(31)
  const living = entryOf(1, { rung: 5, banked: 120, run: 10 })

  test('a 10 km hit is not an event, and a world with no spell feels nothing', () => {
    expect(lifeImpact(living, world, 0, 4)).toBe(living)
    const closed = entryOf(0, { rung: 0 })
    expect(lifeImpact(closed, world, 4, 4)).toBe(closed)
  })

  test('tier 4 leaves nothing, clears the banked time and re-rolls', () => {
    expect(lifeImpact(living, world, 4, 8)).toMatchObject({ rung: 0, banked: 0, tries: 1, run: 10, mode: 1 })
  })

  test('tier 3 leaves microbes with chance 0.85 (keyed by the bin) and nothing otherwise', () => {
    let kept = 0
    const bins = 4000
    for (let bin = 0; bin < bins; bin++) {
      const hit = lifeImpact(living, world, 3, bin)
      expect(hit.banked).toBe(0)
      expect(hit.tries).toBe(1)
      expect([0, 1]).toContain(hit.rung)
      expect(lifeImpact(living, world, 3, bin).rung).toBe(hit.rung)
      kept += hit.rung
    }
    expect(Math.abs(kept / bins - LIFE.deepSurvive)).toBeLessThan(0.02)
  })

  test('a world with no life yet still re-rolls on a lethal hit', () => {
    expect(lifeImpact(entryOf(1), world, 3, 8)).toMatchObject({ rung: 0, tries: 1 })
  })

  test('under ice the shell absorbs tier 3 and tier 4 acts as tier 3', () => {
    const deep = entryOf(2, { rung: 4, banked: 30 })
    expect(lifeImpact(deep, world, lifeTierOf(3, true), 5)).toBe(deep)
    const rungs = Array.from({ length: 800 }, (_, bin) => lifeImpact(deep, world, lifeTierOf(4, true), bin).rung)
    expect(new Set(rungs)).toEqual(new Set([0, 1]))
    expect(Math.abs(rungs.reduce((s, r) => s + r, 0) / rungs.length - LIFE.deepSurvive)).toBeLessThan(0.04)
    expect(lifeImpact(living, world, lifeTierOf(4, false), 5).rung).toBe(0)
  })
})

describe('the 10 km clock', () => {
  const unit = worldOf(1, { a0: 0, w: 1 })
  const rateAt = (age: number): number => clockBetween(unit, age - 0.01, age + 0.01) / 0.02

  test('the 10 km flux is 100 times the tier 3 floor', () => {
    expect(LIFE.clockFlux).toBeCloseTo(100 * IMPACT_FLOOR, 12)
  })

  test('slows young worlds the most: 8% at the floor, about 14 times at 100 s, 1.4 times at 300 s', () => {
    expect(1 / rateAt(20000)).toBeCloseTo(1 + LIFE.clockDelta * LIFE.clockFlux, 6)
    expect(1 / rateAt(20000)).toBeGreaterThan(1.08)
    expect(1 / rateAt(20000)).toBeLessThan(1.09)
    expect(1 / rateAt(100)).toBeGreaterThan(13.5)
    expect(1 / rateAt(100)).toBeLessThan(14.5)
    expect(1 / rateAt(300)).toBeGreaterThan(1.35)
    expect(1 / rateAt(300)).toBeLessThan(1.45)
  })

  test('adds up across intervals, counts nothing before the world forms and is the plain clock for weight 0', () => {
    expect(clockBetween(unit, 100, 400) + clockBetween(unit, 400, 900)).toBeCloseTo(clockBetween(unit, 100, 900), 9)
    expect(clockBetween(worldOf(1, { a0: 500 }), 0, 500)).toBe(0)
    expect(clockBetween(worldOf(1, { w: 0 }), 100, 900)).toBeCloseTo(800, 9)
    expect(clockBetween(unit, 50, 40)).toBe(0)
  })

  test('the inverse returns the time that banks an amount, early and late', () => {
    for (const w of [0, 0.5, 1, 2]) {
      const world = worldOf(1, { a0: 20, w })
      for (const [from, amount] of [[0, 40], [20, 5], [50, 300], [400, 2000], [3000, 9000]]) {
        const t = clockSolve(world, from, amount)
        expect(Math.abs(clockBetween(world, from, t) - amount)).toBeLessThan(1e-7)
      }
      expect(clockSolve(world, 77, 0)).toBe(77)
    }
  })

  test('lifeWorld reads the focus weight and forming time of the slot from the hazard row', () => {
    let sysId = 1
    while (hazardRow(SEED, sysId).planets.length === 0) {
      sysId++
    }
    const row = hazardRow(SEED, sysId)
    const planet = row.planets[0]
    const world = lifeWorld(row, planet, 100, true)
    expect(world.a0).toBe(100 + row.forms[0])
    expect(world.w).toBe(row.weight[0])
    expect(world.locked).toBe(true)
    expect(world.flareFrom).toBe(100 + LIFE.flareAge)
  })
})

describe('the slot predicate and the forecast', () => {
  const SUN = 12

  function scan(accept: (mode: SlotMode) => boolean): { sysId: number; planet: ReturnType<typeof systemOfStar>['planets'][number]; mode: SlotMode } {
    for (let sysId = 1; sysId < 4000; sysId++) {
      const spec = systemOfStar(SEED, sysId)
      for (const planet of spec.planets) {
        const mode = slotMode(planet, habitabilityLight(SUN), 0, 0, 0, null, 0, 0)
        if (accept(mode)) {
          return { sysId, planet, mode }
        }
      }
    }
    throw new Error('no slot found')
  }

  test('gives 1 for a surface world, 2 for an icy ocean world, 0 for a lost one', () => {
    const surface = scan((m) => m === 1)
    const ice = scan((m) => m === 2)
    expect(surface.mode).toBe(1)
    expect(ice.mode).toBe(2)
    const light = habitabilityLight(SUN)
    expect(slotMode(surface.planet, light, 1 << surface.planet.index, 0, 0, null, 0, 0)).toBe(0)
    expect(slotMode(surface.planet, light, 0, 1e9, 0, null, 0, 0)).toBe(0)
    expect(slotMode(surface.planet, light, 0, 0, 1 << surface.planet.index, null, 0, 0)).toBe(0)
  })

  test('the traits go through the effective spec, and summarizeSystem counts the same worlds', () => {
    const light = habitabilityLight(SUN)
    for (let sysId = 1; sysId <= 150; sysId++) {
      const spec = systemOfStar(SEED, sysId)
      for (const traits of [0, 0b1, 0b10, 1 << 8, 0b101]) {
        const effective = effectiveSpec(spec, traits, 0)
        const modes = spec.planets.map((planet) => slotMode(planet, light, 0, 0, 0, null, traits, 0))
        expect(modes).toEqual(effective.planets.map((planet) => slotMode(planet, light, 0, 0, 0, null, 0, 0)))
        expect(modes.filter((m) => m === 1).length).toBe(summarizeSystem(effective, SUN).habitable)
      }
    }
  })

  test('habitableUntil finds the first change on the light curve', () => {
    let checked = 0
    let bisected = 0
    for (let sysId = 1; sysId < 4000 && checked < 6; sysId++) {
      for (const planet of systemOfStar(SEED, sysId).planets) {
        const host = { mass: SUN, pair: null, kind: Kind.Star, ageSeconds: 0 }
        const facts = { mask: 0, cut: 0, forming: 0, traits: 0, climate: 0 }
        const mode = slotMode(planet, habitabilityLight(SUN), 0, 0, 0, null, 0, 0)
        if (mode === 0) {
          expect(habitableUntil(planet, host, 1, facts)).toBe(0)
          continue
        }
        const life = lifetimeOfMass(SUN)
        const until = habitableUntil(planet, host, mode, facts)
        expect(until).toBeGreaterThan(0)
        expect(until).toBeLessThanOrEqual(life)
        const at = (dt: number): SlotMode => {
          const aged = ageHost(SUN, null, { ageSeconds: dt, kind: Kind.Star, giant: dt >= 0.9 * life })
          return slotMode(planet, habitabilityLight(aged.mass, aged.pair), 0, 0, 0, null, 0, 0)
        }
        if (until < life) {
          bisected++
          expect(at(until - 1e-3)).toBe(mode)
          expect(at(until + 1e-3)).not.toBe(mode)
          expect(habitableUntil(planet, host, mode, facts, until / 2)).toBeCloseTo(until / 2, 9)
        }
        if (until < life) {
          expect(habitableUntil(planet, { ...host, ageSeconds: until + 1e-2 }, mode, facts)).toBe(0)
        }
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(bisected).toBeGreaterThan(0)
  })
})

describe('the life digest', () => {
  const a: LifeRecord = { sysId: 3, life: [entryOf(1, { slot: 1, rung: 3, banked: 4.5 }), entryOf(2, { slot: 0 })] }
  const b: LifeRecord = { sysId: 9, life: [entryOf(1, { slot: 2, since: 12, endedAt: 5, cause: LIFE_CAUSE.star })] }

  test('is 16 hex digits, independent of record and slot order, and pinned', () => {
    const digest = lifeDigest([a, b])
    expect(digest).toMatch(/^[0-9a-f]{16}$/)
    expect(lifeDigest([b, a])).toBe(digest)
    expect(lifeDigest([{ sysId: 3, life: [...(a.life ?? [])].reverse() }, b])).toBe(digest)
    expect(digest).toBe(PINNED)
  })

  test('sees every field and skips only records that predate life', () => {
    const digest = lifeDigest([a, b])
    const fields: Partial<LifeSlot>[] = [{ mode: 2 }, { since: 1 }, { run: 1 }, { rung: 4 }, { banked: 4.6 }, { tries: 1 }, { nudges: 1 }, { endedAt: 9 }, { cause: LIFE_CAUSE.merger }, { slot: 5 }]
    for (const change of fields) {
      expect(lifeDigest([{ sysId: 3, life: [{ ...(a.life ?? [])[0], ...change }, (a.life ?? [])[1]] }, b])).not.toBe(digest)
    }
    expect(lifeDigest([a, b, { sysId: 4 }])).toBe(digest)
    expect(lifeDigest([a, b, { sysId: 4, life: [] }])).not.toBe(digest)
    expect(lifeDigest([])).not.toBe(digest)
  })
})

const PINNED = '8d9366881a082214'

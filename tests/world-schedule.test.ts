import { describe, expect, test } from 'bun:test'
import { Rng } from '../src/sim/rng'
import { civDigest, numbersDigest } from '../src/systems/civ/digest'
import { advance } from '../src/systems/civ/loop'
import { ERA, PURPOSE_COUNT, WORLD } from '../src/systems/world/config'
import { createRun, FOUND_YEAR, runTo, type WorldRun } from '../src/systems/world/run'
import { catchUpAll, owedSince, pendingTicks, schedulePass, type Slot } from '../src/systems/world/schedule'
import { MAX_SNAP_CHARS, SNAP_WIDTHS, snapshotAt, snapshotBytes, snapshotsOf, unpack } from '../src/systems/world/snapshot'
import { exportWorld, importWorld, worldDigest } from '../src/systems/world/state'
import { landOf, leapYear, newRun } from './helpers/worldRun'

const PAST_LEAP = 300e6

/* Worlds of several classes, founded at staggered years on one clock (the lab's many-worlds mode and W3's live civs). */
const SPECS: [string, number][] = [
  ['temperate', 2],
  ['ocean', 4],
  ['desert', 5],
  ['frozen', 6],
  ['under', 7],
  ['heavy', 8],
  ['temperate', 3],
  ['temperate', 9],
]
const STAGGER = 2e6

function runOf(i: number): WorldRun {
  const [cls, seed] = SPECS[i]
  const b = landOf(cls, 1000 + seed)
  return createRun(seed, b.land, b.kind.under, FOUND_YEAR + i * STAGGER)
}

function endOf(i: number): number {
  const [cls, seed] = SPECS[i]
  return leapYear(cls, seed) + i * STAGGER + 40e6
}

const alone = new Map<number, string>()
function aloneDigest(i: number): string {
  let d = alone.get(i)
  if (d === undefined) {
    const run = runOf(i)
    runTo(run, endOf(i))
    d = worldDigest(run.world)
    alone.set(i, d)
  }
  return d
}

function slotsOf(runs: WorldRun[]): Slot[] {
  return runs.map((r) => ({ world: r.world, land: r.land, limit: r.civ.civYear }))
}

describe('the lag scheduler', () => {
  for (const order of ['forward', 'reversed', 'shuffled'] as const) {
    test(`${order}: random clock steps, random budgets and a wandering watched world reach each world's own digest`, () => {
      const rng = new Rng(order.length * 7)
      const idx = SPECS.map((_, i) => i)
      if (order === 'reversed') {
        idx.reverse()
      } else if (order === 'shuffled') {
        for (let i = idx.length - 1; i > 0; i--) {
          const j = rng.int(0, i + 1)
          ;[idx[i], idx[j]] = [idx[j], idx[i]]
        }
      }
      const runs = idx.map((i) => runOf(i))
      const ends = idx.map((i) => endOf(i))
      const last = Math.max(...ends)
      let year = FOUND_YEAR
      let passes = 0
      while (year < last) {
        year = Math.min(last, year + [10, 1000, 100e3, 1e6][rng.int(0, 4)])
        runs.forEach((r, k) => advance(r.civ, Math.min(year, ends[k])))
        const watched = rng.next() < 0.3 ? rng.int(0, runs.length) : -1
        const budget = rng.int(1, 40)
        const res = schedulePass(slotsOf(runs), budget, watched)
        expect(res.background).toBeLessThanOrEqual(budget)
        if (watched >= 0) {
          expect(pendingTicks(runs[watched].world, runs[watched].civ.civYear)).toBe(0)
        }
        passes++
        if (rng.next() < 0.02) {
          const k = rng.int(0, runs.length)
          runs[k].world = importWorld(exportWorld(runs[k].world))
        }
      }
      expect(passes).toBeGreaterThan(30)
      catchUpAll(slotsOf(runs))
      runs.forEach((r, k) => {
        expect(pendingTicks(r.world, r.civ.civYear)).toBe(0)
        expect(worldDigest(r.world)).toBe(aloneDigest(idx[k]))
      })
    }, 300_000)
  }

  test('fairness: worlds that owe the same get their ticks in turn, and the world with the oldest owed tick is served first', () => {
    const runs = [0, 6, 7].flatMap((i) => [runOf(i), runOf(i)])
    const farms = Math.min(...runs.map((r) => r.civ.civYear)) + 8e6
    runs.forEach((r) => advance(r.civ, farms))
    const served = runs.map(() => 0)
    for (let pass = 0; pass < 200; pass++) {
      const before = runs.map((r) => r.world.ticks)
      const owed = runs.map((r) => owedSince(r.world, r.civ.civYear))
      const most = owed.indexOf(Math.min(...owed))
      schedulePass(slotsOf(runs), 3)
      runs.forEach((r, k) => (served[k] += r.world.ticks - before[k]))
      if (owed[most] < Infinity) {
        expect(runs[most].world.ticks).toBeGreaterThan(before[most])
      }
    }
    for (let k = 0; k < runs.length; k += 2) {
      expect(Math.abs(served[k] - served[k + 1])).toBeLessThanOrEqual(1)
    }
  }, 120_000)

  test('250 live worlds at 4 background ticks a pass: the background stays at 4, the watched world is current every pass', () => {
    const b = landOf('temperate', 1002)
    const runs = Array.from({ length: 250 }, (_, i) => createRun(1 + (i % 9), b.land, false, FOUND_YEAR + i * 10e3))
    let year = FOUND_YEAR + 12e6
    for (let pass = 0; pass < 60; pass++) {
      year += 64 * 2.78e6 / 60
      runs.forEach((r) => advance(r.civ, year))
      const watched = pass % 250
      const res = schedulePass(slotsOf(runs), 4, watched)
      expect(res.background).toBeLessThanOrEqual(4)
      expect(pendingTicks(runs[watched].world, runs[watched].civ.civYear)).toBe(0)
    }
  }, 120_000)

  test('the civ digest is the same with and without worlds scheduled beside it', () => {
    const runs = [0, 1, 2].map((i) => runOf(i))
    const bare = [0, 1, 2].map((i) => runOf(i))
    bare.forEach((r) => (r.civ.script = null))
    const end = Math.max(...[0, 1, 2].map((i) => endOf(i)))
    for (let mark = 1; mark <= 8; mark++) {
      const year = FOUND_YEAR + Math.floor(((end - FOUND_YEAR) * mark) / 8)
      runs.forEach((r) => advance(r.civ, year))
      bare.forEach((r) => advance(r.civ, year))
      schedulePass(slotsOf(runs), 50, mark % 3)
      runs.forEach((r, k) => expect(civDigest(r.civ)).toBe(civDigest(bare[k].civ)))
    }
  }, 120_000)
})

describe('snapshots', () => {
  test('looking back reads snapshots and never moves the digest; a snapshot holds the borders of its year', () => {
    const run = newRun('temperate', 3)
    runTo(run, leapYear('temperate', 3) + PAST_LEAP)
    const before = worldDigest(run.world)
    const list = snapshotsOf(run.world)
    expect(list.length).toBeGreaterThan(8)
    for (const snap of list) {
      const past = unpack(snap)
      expect(past.owner.length).toBe(WORLD.regions)
      expect(snapshotAt(run.world, snap.year)?.year).toBe(snap.year)
    }
    expect(worldDigest(run.world)).toBe(before)
  }, 60_000)

  test('a snapshot taken mid-run unpacks to the borders and towns the world had that tick', () => {
    const run = newRun('temperate', 9)
    advance(run.civ, leapYear('temperate', 9))
    let checked = 0
    let keys = run.world.snaps.keys.length
    let eras = run.world.snaps.era.length
    for (;;) {
      if (runTo(run, run.civ.civYear, 1) === 0) {
        break
      }
      const w = run.world
      const fresh = w.snaps.keys.length !== keys ? w.snaps.keys.at(-1) : w.snaps.era.length !== eras ? w.snaps.era.at(-1) : undefined
      keys = w.snaps.keys.length
      eras = w.snaps.era.length
      if (fresh === undefined || fresh.year !== w.year || fresh.kind > 1) {
        continue
      }
      const past = unpack(fresh)
      for (const r of run.land.habList) {
        expect(past.owner[r]).toBe(w.owner[r])
      }
      const towns = w.cities.filter((c) => c.diedAt < 0).length
      expect(past.towns.filter((t) => !t.ruin).length).toBe(towns)
      checked++
    }
    expect(checked).toBeGreaterThan(5)
  }, 60_000)

  test("the model's limits fit the snapshot layout's field widths", () => {
    const fits = (n: number, bits: number): boolean => n <= 2 ** bits
    expect(fits(WORLD.regions, SNAP_WIDTHS.region)).toBe(true)
    expect(fits(WORLD.countryIds + 1, SNAP_WIDTHS.ownerId)).toBe(true)
    expect(WORLD.countriesAlive + 1).toBeLessThanOrEqual(SNAP_WIDTHS.owners)
    expect(fits(PURPOSE_COUNT, SNAP_WIDTHS.purpose)).toBe(true)
    expect(fits(Object.keys(ERA).length, SNAP_WIDTHS.era)).toBe(true)
    expect(WORLD.citiesAlive).toBeLessThan(2 ** SNAP_WIDTHS.live)
    expect(WORLD.citiesAlive + WORLD.ruinsKept).toBeLessThan(2 ** SNAP_WIDTHS.ruins)
  })

  test('memory is bounded: at most eraSnaps + keySnaps pictures per world, each under its byte cap, over seeds and classes', () => {
    const perSnap = MAX_SNAP_CHARS
    for (const [cls, seed] of SPECS) {
      const run = newRun(cls, seed)
      runTo(run, leapYear(cls, seed) + PAST_LEAP)
      const w = run.world
      expect(w.snaps.era.length).toBeLessThanOrEqual(WORLD.eraSnaps)
      expect(w.snaps.keys.length).toBeLessThanOrEqual(WORLD.keySnaps)
      expect(snapshotBytes(w)).toBeLessThanOrEqual((WORLD.eraSnaps + WORLD.keySnaps) * perSnap)
      for (const snap of [...w.snaps.era, ...w.snaps.keys]) {
        expect(snap.data.length).toBeLessThanOrEqual(perSnap)
      }
    }
  }, 120_000)
})

describe('goldens', () => {
  const GOLDEN: [string, number, string][] = [
    ['temperate', 2, '9190787c0714a838'],
    ['temperate', 3, '63f11e44069160d0'],
    ['temperate', 9, '6b2e4d224c32f686'],
    ['temperate', 17, '0d820740ab9e30d4'],
    ['ocean', 4, '66643d3f68f183b3'],
    ['desert', 5, 'dac946afc650861b'],
    ['frozen', 6, '64e000de125a5efa'],
    ['under', 7, 'da3ede454e16be41'],
    ['heavy', 8, '8e28590bab4cb287'],
  ]
  for (const [cls, seed, digest] of GOLDEN) {
    test(`${cls} ${seed} at 300 Myr past the leap is pinned`, () => {
      const run = newRun(cls, seed)
      runTo(run, leapYear(cls, seed) + PAST_LEAP)
      expect(worldDigest(run.world)).toBe(digest)
    }, 60_000)
  }

  /* The same world without its snapshots: a change to the look-back coding alone moves the pin above, never this one. */
  test('temperate 2 at 300 Myr past the leap, snapshots left out, is pinned', () => {
    const run = newRun('temperate', 2)
    runTo(run, leapYear('temperate', 2) + PAST_LEAP)
    const data = exportWorld(run.world)
    data.snaps = null
    const text = JSON.stringify(data)
    expect(numbersDigest(Array.from(text, (c) => c.charCodeAt(0)))).toBe('6671eb404bfa90f4')
  }, 60_000)
})

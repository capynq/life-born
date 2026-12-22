import { describe, expect, test } from 'bun:test'
import { tapWorldRows, WORLD_ROW_NAMES } from '../src/features/worlds'
import { Rng } from '../src/sim/rng'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { COL } from '../src/systems/world/script'
import { WORLD } from '../src/systems/world/config'
import { pendingTicks } from '../src/systems/world/schedule'
import { exportWorld, importWorld, worldDigest } from '../src/systems/world/state'
import { advanceWorld, nextFullYear, nextTickYear, nextWarYear } from '../src/systems/world/tick'
import type { War, WorldState } from '../src/systems/world/types'
import type { WorldRun } from '../src/systems/world/run'
import { homeSetUp, recordsOf } from './helpers/worldSim'
import { leapYear, newRun } from './helpers/worldRun'

const RUNS: [string, number][] = [['temperate', 2], ['temperate', 3], ['temperate', 9], ['desert', 5], ['heavy', 8]]

/* Runs the world one tick at a time, grid ticks and war ticks alike: a limit just past the next tick's year lets exactly that one through. */
function eachTick(run: WorldRun, end: number, seen: (year: number, war: boolean, before: Before) => void): void {
  advance(run.civ, end)
  for (;;) {
    const s = run.world
    const next = nextTickYear(s)
    if (next < 0 || next >= run.civ.civYear) {
      return
    }
    const before = snapshotOf(s)
    const war = next !== nextFullYear(s)
    expect(advanceWorld(s, run.land, next + 1)).toBe(1)
    seen(next, war, before)
  }
}

interface Before {
  year: number
  warAt: number
  ticks: number
  stageTicks: number
  era: number
  stage: number
  gridNext: number
  evNext: number
  snaps: string
  pop: number
  owner: number[]
  wars: War[]
}

function snapshotOf(s: WorldState): Before {
  return { year: s.year, warAt: s.warAt as number, ticks: s.ticks, stageTicks: s.stageTicks, era: s.era, stage: s.stage, gridNext: s.gridNext, evNext: s.evNext, snaps: JSON.stringify(s.snaps), pop: s.pop.reduce((a, b) => a + b, 0), owner: Array.from(s.owner), wars: s.wars.slice() }
}

const digests = new Map<string, string>()
function onceDigest(cls: string, seed: number): string {
  let d = digests.get(`${cls}:${seed}`)
  if (d === undefined) {
    const run = newRun(cls, seed)
    advance(run.civ, leapYear(cls, seed) + 1)
    advanceWorld(run.world, run.land, run.civ.civYear)
    d = worldDigest(run.world)
    digests.set(`${cls}:${seed}`, d)
  }
  return d
}

describe('the war grid', () => {
  test('a war moves between grid ticks, and a war tick touches nothing else', () => {
    let warTicks = 0
    let moved = 0
    let fullTicks = 0
    for (const [cls, seed] of RUNS) {
      const run = newRun(cls, seed)
      eachTick(run, leapYear(cls, seed) + 1, (year, war, before) => {
        const s = run.world
        if (!war) {
          fullTicks++
          return
        }
        warTicks++
        expect(before.wars.length).toBeGreaterThan(0)
        expect(before.stage).toBeGreaterThanOrEqual(STAGE.settled)
        expect(before.stage).toBeLessThanOrEqual(STAGE.spacefaring)
        expect([s.year, s.ticks, s.stageTicks, s.era, s.gridNext, s.evNext]).toEqual([before.year, before.ticks, before.stageTicks, before.era, before.gridNext, before.evNext])
        expect(JSON.stringify(s.snaps)).toBe(before.snaps)
        expect(s.warAt).toBe(year)
        expect(s.cities.filter((c) => c.diedAt >= 0).length).toBeLessThanOrEqual(WORLD.ruinsKept)
        const taken = before.owner.some((o, r) => s.owner[r] !== o)
        moved += taken ? 1 : 0
        if (!taken) {
          expect(s.pop.reduce((a, b) => a + b, 0)).toBe(before.pop)
        }
      })
      expect(run.world.ticks).toBeGreaterThan(100)
    }
    expect(warTicks).toBeGreaterThan(fullTicks / 4)
    expect(moved).toBeGreaterThan(20)
  }, 120_000)

  test('no year is fought twice or lost: the war clock runs on without a gap, at most warStep at a time, and a war ends in its own end year', () => {
    let byTime = 0
    for (const [cls, seed] of RUNS) {
      const run = newRun(cls, seed)
      const fought = new Map<War, number>()
      let clock = -1
      eachTick(run, leapYear(cls, seed) + 1, (year, _war, before) => {
        const s = run.world
        const home = before.stage >= STAGE.settled && before.stage <= STAGE.spacefaring
        if (home && before.wars.length > 0) {
          expect(before.warAt).toBe(clock)
          expect(year - before.warAt).toBeGreaterThan(0)
          expect(year - before.warAt).toBeLessThanOrEqual(WORLD.warStep)
          for (const w of before.wars) {
            fought.set(w, (fought.get(w) ?? 0) + Math.max(0, Math.min(year, w.end) - Math.max(before.warAt, w.start)))
          }
        }
        clock = s.warAt as number
        expect(clock).toBe(year)
        for (const w of before.wars) {
          if (!s.wars.includes(w) && year >= w.end && s.fallAt !== year && s.stage !== STAGE.ended) {
            expect(year).toBe(w.end)
            expect(fought.get(w)).toBe(w.end - w.start)
            byTime++
          }
        }
        if (home) {
          for (const w of s.wars) {
            expect(w.end).toBeGreaterThan(year)
          }
        }
      })
    }
    expect(byTime).toBeGreaterThan(50)
  }, 120_000)

  test('any split of the span gives one digest, and a world saved and loaded mid-war goes on the same', () => {
    for (const [cls, seed] of RUNS) {
      const run = newRun(cls, seed)
      advance(run.civ, leapYear(cls, seed) + 1)
      const rng = new Rng(seed)
      let midWar = 0
      for (;;) {
        const next = nextTickYear(run.world)
        if (next < 0 || next >= run.civ.civYear) {
          break
        }
        const to = Math.min(run.civ.civYear, next + 1 + rng.int(0, [1, 5, 60, 5000][rng.int(0, 4)]))
        advanceWorld(run.world, run.land, to, rng.int(1, 30))
        if ((run.world.warAt as number) > run.world.year && rng.next() < 0.1) {
          run.world = importWorld(exportWorld(run.world))
          midWar++
        }
      }
      expect(midWar).toBeGreaterThan(5)
      expect(worldDigest(run.world)).toBe(onceDigest(cls, seed))
    }
  }, 120_000)

  test('a world saved before war ticks reads its war clock as the year of its last tick', () => {
    const run = newRun('temperate', 3)
    advance(run.civ, leapYear('temperate', 3) + 1)
    while (run.world.wars.length === 0 || run.world.stage !== STAGE.settled || run.world.warAt !== run.world.year) {
      expect(advanceWorld(run.world, run.land, nextTickYear(run.world) + 1)).toBe(1)
    }
    const data = exportWorld(run.world)
    delete data.warAt
    const old = importWorld(data)
    expect(old.warAt).toBe(old.year)
    const bare = importWorld(data)
    delete bare.warAt
    expect(nextWarYear(bare)).toBe(nextWarYear(old))
    advanceWorld(bare, run.land, run.civ.civYear)
    advanceWorld(old, run.land, run.civ.civYear)
    advanceWorld(run.world, run.land, run.civ.civYear)
    expect(worldDigest(old)).toBe(worldDigest(run.world))
    expect(bare.ticks).toBe(run.world.ticks)
    expect(bare.wars).toEqual(run.world.wars)
    expect(Array.from(bare.owner)).toEqual(Array.from(run.world.owner))
  }, 60_000)

  test('a world past its leap or at its end moves no war, and the lag counts the war ticks owed', () => {
    const run = newRun('temperate', 9)
    advance(run.civ, leapYear('temperate', 9) + 1)
    while (run.world.wars.length === 0 || run.world.stage !== STAGE.settled || nextFullYear(run.world) - nextTickYear(run.world) < 20) {
      expect(advanceWorld(run.world, run.land, nextTickYear(run.world) + 1)).toBe(1)
    }
    const s = run.world
    expect(nextWarYear(s)).toBeGreaterThan(s.warAt as number)
    const limit = nextFullYear(s) + 1
    let owed = 0
    const copy = importWorld(exportWorld(s))
    while (nextTickYear(copy) < limit) {
      expect(advanceWorld(copy, run.land, nextTickYear(copy) + 1)).toBe(1)
      owed++
    }
    expect(owed).toBeGreaterThan(1)
    expect(Math.abs(pendingTicks(s, limit) - owed)).toBeLessThanOrEqual(2)
    for (const stage of [STAGE.rising, STAGE.starfaring, STAGE.inward, STAGE.ended]) {
      const other = importWorld(exportWorld(s))
      other.stage = stage
      expect(nextWarYear(other)).toBe(-1)
    }
  }, 60_000)

  test('in the sim, the watched world\'s tables go out after a war tick, with the war tick\'s year in its row', () => {
    const probe = homeSetUp()
    const home = probe.homes[0]
    const isHome = (key: { sysId: number; slot: number }): boolean => key.sysId === home.sysId && key.slot === home.slot
    let settled = -1
    tapWorldRows(probe.host.region, (record, row) => {
      settled = settled < 0 && isHome(record.key) && row[COL.stage] === STAGE.settled ? row[COL.year] : settled
    })
    for (let k = 0; k < 900 && settled < 0; k++) {
      probe.host.region.step()
    }
    expect(settled).toBeGreaterThan(0)
    const { host } = homeSetUp()
    while ((host.region.civ!.yearAt(host.region.steps + 1) as number) <= settled) {
      host.region.step()
    }
    host.handle({ type: 'watchWorld', world: { sysId: home.sysId, slot: home.slot } })
    let year = settled + 1
    host.civPacer.advanceTo(year, false)
    const record = recordsOf(host).find((r) => isHome(r.key))!
    const width = WORLD_ROW_NAMES.length
    let stamp = -1
    let seen = 0
    for (let k = 0; k < 2000 && seen < 5; k++) {
      year += WORLD.warStep
      host.civPacer.advanceTo(year, false)
      const onWarTick = record.world.wars.length > 0 && record.world.stage === STAGE.settled && (record.world.warAt as number) > record.world.year
      let detail = -1
      let row = -1
      for (let frame = 0; frame < 6; frame++) {
        const f = host.snapshot().frame
        for (let o = 0; o < f.worldRows.length; o += width) {
          row = f.worldRows[o + WORLD_ROW_NAMES.indexOf('civ')] === record.civ ? f.worldRows[o + WORLD_ROW_NAMES.indexOf('year')] : row
        }
        detail = f.worldRegions.length > 0 ? f.worldDetailStamp : detail
      }
      if (onWarTick) {
        expect(detail).toBeGreaterThan(stamp)
        expect(row).toBe(record.world.warAt as number)
        seen++
      }
      stamp = Math.max(stamp, detail)
    }
    expect(seen).toBe(5)
  }, 300_000)
})

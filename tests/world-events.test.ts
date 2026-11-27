import { describe, expect, test } from 'bun:test'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { BLIGHT, ERA, FORM, LOG, NO_CITY, NONE, RUIN, SNAP, WORLD } from '../src/systems/world/config'
import { aliveCount } from '../src/systems/world/countries'
import { peopleOf, totalOf } from '../src/systems/world/growth'
import { excessOf, spreadPlague } from '../src/systems/world/plague'
import { spreadFamine } from '../src/systems/world/famine'
import { targetCount } from '../src/systems/world/politics'
import type { WorldRun } from '../src/systems/world/run'
import { varsAt } from '../src/systems/world/script'
import { exportWorld, importWorld } from '../src/systems/world/state'
import { advanceWorld, nextTickYear } from '../src/systems/world/tick'
import type { CivVars } from '../src/systems/world/types'
import { leapYear, newRun } from './helpers/worldRun'

/* The W1b events on real seeds (found by a seed scan): each runs one tick at a time behind a civ run to just past its leap, and every new log row is handed to the check with the state as that tick left it. */
type Row = number[]

function watch(cls: string, seed: number, each: (run: WorldRun, fresh: Row[], before: WorldRun['world']) => void): WorldRun {
  const run = newRun(cls, seed)
  advance(run.civ, leapYear(cls, seed) + 1e6)
  let last: Row | undefined
  let before = importWorld(exportWorld(run.world))
  while (advanceWorld(run.world, run.land, run.civ.civYear, 1) === 1) {
    const log = run.world.log
    const fresh: Row[] = []
    for (let i = log.length - 1; i >= 0 && log[i] !== last; i--) {
      fresh.unshift(log[i])
    }
    last = log.at(-1)
    each(run, fresh, before)
    before = run.world.stage >= STAGE.settled && run.world.stage <= STAGE.spacefaring ? importWorld(exportWorld(run.world)) : before
  }
  return run
}

function kinds(rows: Row[], kind: number): Row[] {
  return rows.filter((r) => r[1] === kind)
}

const vars: CivVars = { stage: 0, progress: 0, cover: 0, K: 0, T: 0, era: 0, pattern: -1 }

describe('plague', () => {
  test('temperate 9: an outbreak at a town walks town to town, strikes many regions, ends on its pattern end and leaves scars', () => {
    let started = 0
    let ended = 0
    let struck = 0
    let biggest = 0
    watch('temperate', 9, (run, fresh, before) => {
      const w = run.world
      for (const r of kinds(fresh, LOG.plague)) {
        started++
        expect(w.city[r[4]] !== NO_CITY || before.city[r[4]] !== NO_CITY).toBe(true)
      }
      const b = w.blights.find((x) => x.kind === BLIGHT.plague)
      if (b !== undefined) {
        for (const r of run.land.habList) {
          if (w.sickAt[r] >= b.start && before.sickAt[r] !== w.sickAt[r]) {
            struck++
            expect(before.city[r] !== NO_CITY || w.city[r] !== NO_CITY).toBe(true)
          }
        }
      }
      for (const r of kinds(fresh, LOG.plagueEnded)) {
        ended++
        biggest = Math.max(biggest, r[2])
        expect(w.blights.some((x) => x.kind === BLIGHT.plague && w.year < x.end)).toBe(false)
      }
    })
    expect(started).toBeGreaterThan(0)
    expect(ended).toBe(started)
    expect(struck).toBeGreaterThan(3)
    expect(biggest).toBeGreaterThan(3)
  }, 60_000)

  test('a plague step never takes more people than the world holds above the cover total', () => {
    let checked = 0
    watch('temperate', 9, (run, _fresh, before) => {
      const w = run.world
      const year = nextTickYear(w)
      if (year < 0 || w.blights.length === 0) {
        return
      }
      for (const b of w.blights) {
        const probe = importWorld(exportWorld(w))
        const v = varsAt(probe.row, year, vars)
        const people = peopleOf(probe, run.land)
        const room = excessOf(probe, run.land, v)
        const blight = probe.blights.find((x) => x.kind === b.kind && x.start === b.start)
        if (blight === undefined) {
          continue
        }
        if (b.kind === BLIGHT.plague) {
          spreadPlague(probe, run.land, blight, v, w.year, year)
        } else {
          spreadFamine(probe, run.land, blight, v, w.year, year)
        }
        const after = peopleOf(probe, run.land)
        expect(after).toBeGreaterThanOrEqual(people - room - 1e-6 * people)
        expect(after).toBeGreaterThanOrEqual(Math.min(people, totalOf(run.land, v)) * (1 - 1e-9))
        checked++
      }
      expect(before.year).toBeLessThanOrEqual(w.year)
    })
    expect(checked).toBeGreaterThan(3)
  }, 60_000)
})

describe('famine', () => {
  for (const seed of [2, 13]) {
    test(`temperate ${seed}: harvests fail in farm regions first, spread to dry neighbours, and the fields recover`, () => {
      let started = 0
      let ended = 0
      watch('temperate', seed, (run, fresh) => {
        const w = run.world
        for (const r of kinds(fresh, LOG.famine)) {
          started++
          expect(run.land.habitable[r[4]]).toBe(1)
          expect(w.hungerAt[r[4]]).toBe(r[0])
        }
        for (const r of kinds(fresh, LOG.famineEnded)) {
          ended++
          expect(r[2]).toBeGreaterThan(0)
          for (const reg of run.land.habList) {
            if (w.hungerAt[reg] >= 0) {
              expect(w.fedAt[reg]).toBeGreaterThanOrEqual(w.hungerAt[reg])
            }
          }
        }
      })
      expect(started).toBeGreaterThan(0)
      expect(ended).toBe(started)
    }, 60_000)
  }
})

describe('unions', () => {
  test('temperate 13: a union folds the weaker country in as a member line, and a break-up frees that line whole', () => {
    let unions = 0
    let breakups = 0
    watch('temperate', 13, (run, fresh, before) => {
      const w = run.world
      for (const r of [...kinds(fresh, LOG.union), ...kinds(fresh, LOG.unionFormed)]) {
        unions++
        const weak = w.countries[r[3]]
        expect(weak.ended).toBe(r[0])
        let lines = 0
        for (const reg of run.land.habList) {
          lines += w.owner[reg] === r[2] && w.member[reg] !== NONE ? 1 : 0
        }
        expect(lines).toBeGreaterThan(0)
        if (r[1] === LOG.unionFormed) {
          expect(w.countries[r[2]].form).toBe(FORM.union)
        }
      }
      for (const r of kinds(fresh, LOG.breakup)) {
        breakups++
        const free = r[3]
        const line = w.countries[free].root
        let held = 0
        for (const reg of run.land.habList) {
          held += w.owner[reg] === free ? 1 : 0
          if (before.owner[reg] === r[2] && w.owner[reg] === free) {
            expect(before.member[reg]).not.toBe(NONE)
          }
        }
        expect(held).toBeGreaterThan(0)
        expect(line).toBeGreaterThanOrEqual(0)
      }
    })
    expect(unions).toBeGreaterThan(5)
    expect(breakups).toBeGreaterThan(3)
  }, 60_000)

  test('a country younger than the union grace never joins a union', () => {
    for (const seed of [3, 13, 17]) {
      watch('temperate', seed, (run, fresh) => {
        for (const r of [...kinds(fresh, LOG.union), ...kinds(fresh, LOG.unionFormed)]) {
          const w = run.world
          const weak = w.countries[r[3]]
          expect(r[0] - weak.founded).toBeGreaterThanOrEqual(WORLD.unionGrace)
        }
      })
    }
  }, 120_000)
})

describe('the Fall', () => {
  test('temperate 3: towers fall to ruin, every country ends, the world stays dark, then small countries rise among the ruins', () => {
    let fallAt = -1
    let fallEra = -1
    let risen = 0
    let maxAfter = 0
    const run = watch('temperate', 3, (r, fresh) => {
      const w = r.world
      for (const row of kinds(fresh, LOG.fall)) {
        fallAt = row[0]
        fallEra = w.snaps.era.filter((p) => p.kind === SNAP.fall).at(-1)?.era ?? -1
        expect(aliveCount(w)).toBe(0)
        expect(r.land.habList.every((reg) => w.owner[reg] === NONE)).toBe(true)
        const live = w.cities.filter((c) => c.diedAt < 0).length
        const fell = w.cities.filter((c) => c.diedAt === fallAt && c.cause === RUIN.fall).length
        expect(fell).toBe(Math.min(row[2], WORLD.ruinsKept))
        expect(row[2] / (row[2] + live)).toBeGreaterThanOrEqual(WORLD.fallRuin[0] - 0.05)
        expect(row[2] / (row[2] + live)).toBeLessThanOrEqual(WORLD.fallRuin[1] + 0.05)
      }
      if (fallAt >= 0 && w.year - fallAt < WORLD.darkYears) {
        expect(w.cities.some((c) => c.founded > fallAt)).toBe(false)
        expect(w.countries.some((c) => c.founded > fallAt)).toBe(false)
      }
      risen += kinds(fresh, LOG.rise).length
      if (fallAt >= 0 && w.stage >= STAGE.settled && w.stage <= STAGE.spacefaring) {
        maxAfter = Math.max(maxAfter, aliveCount(w))
        const row = w.row
        expect(aliveCount(w)).toBeLessThanOrEqual(Math.max(targetCount(varsAt(row, w.year, vars).K, w.era), WORLD.countriesAlive))
      }
    })
    expect(fallAt).toBeGreaterThan(0)
    expect(fallEra).toBeGreaterThanOrEqual(ERA.industrial)
    expect(risen).toBeGreaterThan(0)
    expect(maxAfter).toBeGreaterThan(1)
    const w = run.world
    const towers = w.cities.filter((c) => c.diedAt >= 0 && c.cause === RUIN.fall && c.eraNow >= ERA.industrial)
    const villages = w.cities.filter((c) => c.founded > fallAt)
    expect(towers.length).toBeGreaterThan(0)
    expect(villages.length).toBeGreaterThan(0)
  }, 60_000)

  test('a collapse splits the largest country into parts', () => {
    let seen = 0
    for (const seed of [3, 9]) {
      watch('temperate', seed, (run, fresh, before) => {
        for (const r of kinds(fresh, LOG.collapse)) {
          seen++
          expect(r[3]).toBeGreaterThanOrEqual(1)
          expect(aliveCount(run.world)).toBeGreaterThan(aliveCount(before) - 1)
        }
      })
    }
    expect(seen).toBeGreaterThan(0)
  }, 120_000)
})

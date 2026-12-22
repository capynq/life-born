import { describe, expect, test } from 'bun:test'
import { Rng } from '../src/sim/rng'
import { STAGE } from '../src/systems/civ/config'
import { civDigest } from '../src/systems/civ/digest'
import { homeWorldLost } from '../src/systems/civ/hooks'
import { advance } from '../src/systems/civ/loop'
import { coverAt } from '../src/systems/civ/vars'
import { LOG, NO_CITY, NONE, RUIN, WORLD } from '../src/systems/world/config'
import { buildLand } from '../src/systems/world/land'
import { landInputOf, type LandInput } from '../src/systems/world/landInput'
import { buildPartition, cellRegions, fbm2, regionAt, regionAtBrute } from '../src/systems/world/partition'
import { createRun, FOUND_YEAR, runTo, type WorldRun } from '../src/systems/world/run'
import { COL, coverOf } from '../src/systems/world/script'
import { exportWorld, importWorld, worldDigest } from '../src/systems/world/state'
import { advanceWorld } from '../src/systems/world/tick'
import type { Climate, Surface } from '../src/surface/types'
import { TERRAIN } from '../src/surface/terrain'
import { numbersDigest } from '../src/systems/civ/digest'
import { countryRoot } from '../src/systems/world/names'
import { allAtOnce, landOf, leapYear, newRun, tickByTick } from './helpers/worldRun'

const PAST_LEAP = 300e6

function endOf(cls: string, seed: number): number {
  return leapYear(cls, seed) + PAST_LEAP
}

function digestAllAtOnce(cls: string, seed: number, end: number): string {
  const run = newRun(cls, seed)
  allAtOnce(run, end)
  return worldDigest(run.world)
}

describe('regions', () => {
  test('regionAt by buckets equals the brute scan of every seed', () => {
    const rng = new Rng(5)
    for (const seed of [1, 77, 4242]) {
      const p = buildPartition(seed)
      for (let i = 0; i < 20_000; i++) {
        const u = rng.range(-1, 1)
        const a = rng.range(0, 2 * Math.PI)
        const r = Math.sqrt(1 - u * u)
        expect(regionAt(p, r * Math.cos(a), u, r * Math.sin(a))).toBe(regionAtBrute(p, r * Math.cos(a), u, r * Math.sin(a)))
      }
    }
  })

  test("the warp's inlined two-octave noise equals ValueNoise3.fbm bit for bit", () => {
    const rng = new Rng(17)
    for (const seed of [1, 1001, 4242]) {
      const p = buildPartition(seed)
      for (let i = 0; i < 4000; i++) {
        const x = rng.range(-40, 40)
        const y = rng.range(-40, 40)
        const z = rng.range(-40, 40)
        expect(Object.is(fbm2(p, x, y, z), p.noise.fbm(x, y, z, 2))).toBe(true)
      }
    }
  })

  test('the cell map of seed 1001 is pinned', () => {
    const map = cellRegions(buildPartition(1001), 128, 64)
    expect(numbersDigest(Array.from(map))).toBe('60c66e6935852c9d')
    expect(new Set(map).size).toBe(WORLD.regions)
  })
})

describe('determinism and schedule independence', () => {
  const cases: [string, number][] = [
    ['temperate', 2],
    ['desert', 3],
  ]
  for (const [cls, seed] of cases) {
    test(`${cls} ${seed}: same inputs give the same digest, and one tick per call equals all at once`, () => {
      const end = endOf(cls, seed)
      const once = digestAllAtOnce(cls, seed, end)
      expect(digestAllAtOnce(cls, seed, end)).toBe(once)
      const run = newRun(cls, seed)
      const ticks = tickByTick(run, end)
      expect(ticks).toBeGreaterThan(100)
      expect(worldDigest(run.world)).toBe(once)
    }, 60_000)

    test(`${cls} ${seed}: forced current every year from the farms on (every 50 kyr before, every Myr after the leap) equals all at once`, () => {
      const end = endOf(cls, seed)
      const once = digestAllAtOnce(cls, seed, end)
      const run = newRun(cls, seed)
      let year = FOUND_YEAR
      while (year < end) {
        runTo(run, year)
        const stage = run.world.stage
        year += stage < STAGE.settled ? 50_000 : stage <= STAGE.spacefaring ? 1 : 1e6
      }
      runTo(run, end)
      expect(worldDigest(run.world)).toBe(once)
    }, 60_000)

    test(`${cls} ${seed}: export and import at many cut points equals the unbroken run`, () => {
      const end = endOf(cls, seed)
      const once = digestAllAtOnce(cls, seed, end)
      const run = newRun(cls, seed)
      const rng = new Rng(seed)
      let cuts = 0
      tickByTick(run, end, () => {
        if (rng.next() < 0.05) {
          run.world = importWorld(exportWorld(run.world))
          cuts++
        }
      })
      expect(cuts).toBeGreaterThan(10)
      expect(worldDigest(run.world)).toBe(once)
    }, 60_000)

    test(`${cls} ${seed}: export and import after every tick (a fresh cache every tick) equals the unbroken run`, () => {
      const end = endOf(cls, seed)
      const once = digestAllAtOnce(cls, seed, end)
      const run = newRun(cls, seed)
      const ticks = tickByTick(run, end, () => {
        run.world = importWorld(exportWorld(run.world))
      })
      expect(ticks).toBeGreaterThan(100)
      expect(Object.keys(run.world)).not.toContain('cache')
      expect(worldDigest(run.world)).toBe(once)
    }, 60_000)
  }

  test('the civ run to the end first, then the world stepped by year limits below it (the lab schedule), equals all at once', () => {
    const end = endOf('temperate', 5)
    const once = digestAllAtOnce('temperate', 5, end)
    const run = newRun('temperate', 5)
    advance(run.civ, end)
    const rng = new Rng(5)
    for (let year = FOUND_YEAR; year < end; year += rng.int(1, 3000)) {
      advanceWorld(run.world, run.land, year)
    }
    advanceWorld(run.world, run.land, end)
    expect(worldDigest(run.world)).toBe(once)
  }, 60_000)

  test('several worlds advanced in shuffled order, in random spans, equal their own runs', () => {
    const specs: [string, number][] = [
      ['temperate', 4],
      ['ocean', 5],
      ['under', 6],
    ]
    const ends = specs.map(([cls, seed]) => endOf(cls, seed))
    const alone = specs.map(([cls, seed], i) => digestAllAtOnce(cls, seed, ends[i]))
    const runs = specs.map(([cls, seed]) => newRun(cls, seed))
    const rng = new Rng(9)
    const spans = [1, 10, 100, 10_000, 1e6, 50e6]
    for (let round = 0; round < 3000 && runs.some((r, i) => r.civ.civYear < ends[i]); round++) {
      const i = rng.int(0, runs.length)
      const run = runs[i]
      const to = Math.min(ends[i], run.civ.civYear + spans[rng.int(0, spans.length)])
      advance(run.civ, to)
      advanceWorld(run.world, run.land, run.civ.civYear, rng.int(1, 8))
    }
    runs.forEach((run, i) => {
      runTo(run, ends[i])
      expect(worldDigest(run.world)).toBe(alone[i])
    })
  }, 120_000)
})

describe('one way', () => {
  test('the civ digest is the same with and without a world attached, at every mark', () => {
    const b = landOf('temperate', 1002)
    const withWorld = createRun(2, b.land, false)
    const bare = createRun(2, b.land, false)
    bare.civ.script = null
    const end = leapYear('temperate', 2) + PAST_LEAP
    for (let mark = 1; mark <= 12; mark++) {
      const year = Math.floor((end * mark) / 12)
      runTo(withWorld, year)
      advance(bare.civ, year)
      expect(civDigest(withWorld.civ)).toBe(civDigest(bare.civ))
    }
    expect(withWorld.world.ticks).toBeGreaterThan(100)
  }, 60_000)

  test('cover from the script equals the live civ at sampled years', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const probe = newRun('temperate', seed)
      advance(probe.civ, 60e6)
      const farms = probe.rows.find((r) => r[COL.stage] === STAGE.settled)?.[COL.year] ?? 60e6
      const run = newRun('temperate', seed)
      const rng = new Rng(seed)
      const years = Array.from({ length: 20 }, () => rng.int(FOUND_YEAR, farms)).sort((a, b) => a - b)
      for (let y = farms; y < farms + 30_000; y += rng.int(1, 40)) {
        years.push(y)
      }
      let checked = 0
      for (const year of years) {
        advance(run.civ, year + 1)
        const civ = run.civ.civs[0]
        if (civ.stage === STAGE.ended || civ.stage > STAGE.spacefaring) {
          break
        }
        const row = run.rows.filter((r) => r[COL.year] <= year).at(-1)
        if (row !== undefined) {
          expect(coverOf(row, year)).toBe(coverAt(civ, year))
          checked++
        }
      }
      expect(checked).toBeGreaterThan(200)
    }
  }, 60_000)
})

function capsHold(run: WorldRun, end: number): { ticks: number; countriesMax: number; citiesMax: number } {
  let countriesMax = 0
  let citiesMax = 0
  tickByTick(run, end, () => {
    const w = run.world
    countriesMax = Math.max(countriesMax, w.countries.filter((c) => c.ended < 0).length)
    citiesMax = Math.max(citiesMax, w.cities.filter((c) => c.diedAt < 0).length)
    expect(w.wars.length).toBeLessThanOrEqual(WORLD.warsAlive)
    expect(w.cities.filter((c) => c.diedAt >= 0).length).toBeLessThanOrEqual(WORLD.ruinsKept)
    expect(w.log.length).toBeLessThanOrEqual(WORLD.logRows)
    expect(w.countries.length).toBeLessThan(WORLD.countryIds / 2)
  })
  return { ticks: run.world.ticks, countriesMax, citiesMax }
}

describe('caps', () => {
  test('ticks per arc, countries and cities stay within their caps over seeds and classes', () => {
    const seen = { ticks: 0 }
    for (const [cls, seed] of [
      ['temperate', 1],
      ['temperate', 3],
      ['desert', 7],
      ['heavy', 8],
      ['frozen', 9],
      ['under', 10],
    ] as [string, number][]) {
      const run = newRun(cls, seed)
      const end = leapYear(cls, seed) + 1
      const caps = capsHold(run, end)
      expect(caps.ticks).toBeLessThanOrEqual(1000)
      expect(caps.countriesMax).toBeLessThanOrEqual(WORLD.countriesAlive)
      expect(caps.citiesMax).toBeLessThanOrEqual(WORLD.citiesAlive)
      expect(caps.countriesMax).toBeGreaterThan(0)
      seen.ticks = Math.max(seen.ticks, caps.ticks)
    }
    expect(seen.ticks).toBeGreaterThan(300)
  }, 120_000)
})

function syntheticInput(seed: number, habAt: (col: number, row: number) => boolean): LandInput {
  const cols = 128
  const rows = 64
  const n = cols * rows
  const hab = new Uint8Array(n)
  const water = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    hab[i] = habAt(i % cols, Math.floor(i / cols)) ? 1 : 0
    water[i] = 1 - hab[i]
  }
  return { seed, cols, rows, mode: 0, hab, water, shallow: new Uint8Array(n), rough: new Uint8Array(n), river: new Uint8Array(n), forest: new Uint8Array(n), temp: new Float32Array(n).fill(285), rain: new Float32Array(n).fill(0.4), fert: new Float32Array(n).fill(0.8), vein: new Float32Array(n).fill(0.3) }
}

function runOnLand(input: LandInput, seed: number, ice = false): WorldRun {
  const run = createRun(seed, buildLand(input), ice)
  return run
}

describe('failure cases (design 10.2)', () => {
  test('one tiny island: one or two regions, at most two cities, one people', () => {
    const input = syntheticInput(31, (c, r) => c >= 60 && c < 64 && r >= 30 && r < 34)
    const run = runOnLand(input, 3)
    expect(run.land.habList.length).toBeGreaterThan(0)
    expect(run.land.habList.length).toBeLessThanOrEqual(2)
    const caps = capsHold(run, leapYear('temperate', 3) + PAST_LEAP)
    expect(caps.citiesMax).toBeLessThanOrEqual(2)
    expect(caps.countriesMax).toBeLessThanOrEqual(2)
    expect(caps.citiesMax).toBeGreaterThan(0)
  }, 60_000)

  test('a water world with no land and no shelf floats on the whole sea', () => {
    const cols = 128
    const rows = 64
    const n = cols * rows
    const surface = { cls: 'ocean', seed: 5, cols, rows, height: new Float32Array(n), terrain: new Uint8Array(n).fill(TERRAIN.deepWater), seaLevel: 0, waterFraction: 1, iceFraction: 0, lavaCells: 0, atmosphere: true } as Surface
    const climate = { temp: new Float32Array(n).fill(285), precip: new Float32Array(n).fill(0.5), biome: new Uint8Array(n), river: new Uint8Array(n), lake: new Uint8Array(n), shade: new Uint8Array(n), filled: new Float32Array(n), downstream: new Int32Array(n), liquidFraction: 1, iceFraction: 0 } as Climate
    const input = landInputOf(surface, climate, false)
    const run = runOnLand(input, 5)
    expect(run.land.habList.length).toBe(WORLD.regions)
    const caps = capsHold(run, leapYear('ocean', 5) + 1)
    expect(caps.citiesMax).toBeGreaterThan(10)
    expect(caps.countriesMax).toBeGreaterThan(1)
  }, 60_000)

  test('an ice world under the shell: every region is home and the space age ticks at 50 years', () => {
    const run = newRun('under', 11)
    expect(run.land.habList.length).toBe(WORLD.regions)
    const end = leapYear('under', 11) + 1
    const steps = new Set<number>()
    tickByTick(run, end, () => {
      if (run.world.stage === STAGE.spacefaring) {
        steps.add(run.world.gridStep)
      }
    })
    expect(steps.has(WORLD.tick.spacefaringIce)).toBe(true)
    expect(steps.has(WORLD.tick.spacefaring)).toBe(false)
    expect(run.world.ice).toBe(1)
  }, 60_000)

  test('a civ that ends in year 200 leaves no cities and no ruins; the log keeps its founding and its end (the sim hook reaches the world like a key)', () => {
    const run = newRun('temperate', 12)
    advance(run.civ, FOUND_YEAR + 200)
    homeWorldLost(run.civ, 0, FOUND_YEAR + 200, null, true)
    runTo(run, FOUND_YEAR + 10_000)
    const w = run.world
    expect(w.stage).toBe(STAGE.ended)
    expect(w.cities.length).toBe(0)
    expect(w.log[0][1]).toBe(7)
    expect(w.log.at(-1)?.[1]).toBe(8)
    expect(w.log.at(-1)?.[0]).toBe(FOUND_YEAR + 200)
  })

  test('a desert world with about 190 regions keeps its caps', () => {
    const run = newRun('desert', 13)
    expect(run.land.habList.length).toBeGreaterThanOrEqual(185)
    const caps = capsHold(run, leapYear('desert', 13) + PAST_LEAP)
    expect(caps.ticks).toBeLessThanOrEqual(1000)
    expect(caps.countriesMax).toBeLessThanOrEqual(WORLD.countriesAlive)
    expect(caps.citiesMax).toBeLessThanOrEqual(WORLD.citiesAlive)
  }, 60_000)

  test('a region the model owns is always habitable, and a city sits on its own region', () => {
    const run = newRun('temperate', 14)
    tickByTick(run, leapYear('temperate', 14) + 1, () => {
      const w = run.world
      for (let r = 0; r < WORLD.regions; r++) {
        if (w.owner[r] !== NONE) {
          expect(run.land.habitable[r]).toBe(1)
        }
        if (w.city[r] !== NO_CITY) {
          expect(w.cities.find((c) => c.id === w.city[r])?.region).toBe(r)
        }
      }
    })
  }, 60_000)
})

describe('ruins', () => {
  test('wars raze some towns; a ruin stays on its region until a new city is built over it', () => {
    let razed = 0
    for (const seed of [1, 2, 3, 4]) {
      const run = newRun('temperate', seed)
      tickByTick(run, leapYear('temperate', seed) + 1, () => {
        const w = run.world
        for (const c of w.cities) {
          if (c.diedAt >= 0) {
            expect(w.city[c.region] === c.id).toBe(false)
          }
        }
      })
      const oldest = run.world.log[0][0]
      for (const c of run.world.cities.filter((x) => x.diedAt >= 0 && x.cause === RUIN.war)) {
        razed++
        expect(c.diedAt < oldest || run.world.log.some((r) => r[1] === LOG.razed && r[0] === c.diedAt && r[4] === c.region)).toBe(true)
      }
    }
    expect(razed).toBeGreaterThan(0)
  }, 60_000)
})

describe('names', () => {
  test('country roots are distinct within a civ and do not depend on the order they are asked in', () => {
    const forward = Array.from({ length: 48 }, (_, i) => countryRoot(901, 3, i))
    expect(new Set(forward).size).toBe(48)
    const backward = Array.from({ length: 48 }, (_, i) => countryRoot(902, 3, 47 - i)).reverse()
    const again = Array.from({ length: 48 }, (_, i) => countryRoot(902, 3, i))
    expect(backward).toEqual(again)
  })
})

describe('golden', () => {
  test('the temperate world of seed 2 at 300 Myr past the leap is pinned', () => {
    expect(digestAllAtOnce('temperate', 2, endOf('temperate', 2))).toBe('684d0b8cd32fffd8')
  }, 60_000)
})

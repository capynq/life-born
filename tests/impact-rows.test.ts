import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { planetLedger, planetSystemsFeature, recordOf, type SystemRecord } from '../src/features/planetSystems'
import { bombardSystem } from '../src/features/planetSystems/bombard'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Kind } from '../src/sim/bodies'
import { BIN_CAP, expectedHitsPerBin, hazardRow, impactsInBin, scratchImpacts, TRAIT_SLOTS } from '../src/systems/bombardment'
import { BOMBARD_RATE_HZ, foldPointInto, stepsToFire, type FoldClock, type FoldPoint } from '../src/systems/foldStep'
import { approachOf, impactorsOfBin, scratchImpactors, shapeOf, sizeKmOf } from '../src/systems/impactor'
import { systemOfStar } from '../src/systems/seed'
import { ImpactWatch } from '../src/worker/impactWatch'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_FLAG } from '../src/worker/impactTables'
import { noWindHooks } from './mass-ledger'

const DT = GAME_SIM.dt
const TIMEOUT = 300_000
const PINNED = [0.6981406307313591, 200.53237387910485, 876.9964020466432, 3226321470]

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(planetSystemsFeature)
}

function bornStar(region: Region, x: number): number {
  const id = region.addBody({ kind: Kind.Dust, x, y: 0, mass: 12 })
  region.bodies.metal[region.bodies.indexOf(id)] = 12 * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

function seedWithRocky(min: number, from = 1): number {
  for (let seed = from; ; seed++) {
    if (systemOfStar(seed, 1).planets.filter((p) => p.composition === 'rocky' || p.composition === 'icy').length >= min) {
      return seed
    }
  }
}

function clockOf(region: Region): FoldClock {
  return { steps: region.steps, time: region.time, epoch: region.epochTime(), acc: region.scheduler.accumulatorOf(bombardSystem.id) }
}

interface Row {
  key: number
  bin: number
  slot: number
  tier: number
  shower: boolean
  shielded: boolean
  hitStep: number
}

function promisesOf(watch: ImpactWatch): Row[] {
  const out: Row[] = []
  for (let k = 0; k < watch.count; k++) {
    const o = k * IMPACT_COLUMNS
    const flags = watch.rows[o + IMPACT_COL.flags]
    out.push({
      key: watch.rows[o + IMPACT_COL.key],
      bin: watch.rows[o + IMPACT_COL.bin],
      slot: watch.rows[o + IMPACT_COL.slot],
      tier: watch.rows[o + IMPACT_COL.tier],
      shower: (flags & IMPACT_FLAG.shower) !== 0,
      shielded: (flags & IMPACT_FLAG.shielded) !== 0,
      hitStep: watch.rows[o + IMPACT_COL.hitStep],
    })
  }
  return out
}

describe('the fold step of a bin', () => {
  noWindHooks()

  test('the bombard system runs at the rate the pure schedule assumes', () => {
    expect(bombardSystem.rateHz).toBe(BOMBARD_RATE_HZ)
  })

  test('at every scheduler phase the pure fold point is the step that moves the cursor, to the bin it names', () => {
    const seed = seedWithRocky(1)
    let compared = 0
    for (let phase = 0; phase < 30; phase++) {
      const region = regionWith(seed)
      const star = bornStar(region, 0)
      for (let s = 0; s < 70; s++) {
        region.step()
      }
      region.scheduler.importState({ ...region.scheduler.exportState(), [bombardSystem.id]: phase * DT })
      const record = recordOf(region, star) as SystemRecord
      const point: FoldPoint = { step: 0, epoch: 0 }
      const bins = [Math.floor(region.time) - 1, Math.floor(region.time), Math.floor(region.time) + 1, Math.floor(region.time) + 2]
      const promised = bins.map((bin) => {
        expect(foldPointInto(point, clockOf(region), DT, bin)).toBe(true)
        return { bin, step: point.step, epoch: point.epoch }
      })
      expect(stepsToFire(clockOf(region), DT)).toBeLessThan(30)
      const folded = new Map<number, { step: number; epoch: number }>()
      const startBin = record.bin as number
      let cursor = startBin
      for (let s = 0; s < 130; s++) {
        region.step()
        const now = (recordOf(region, star) as SystemRecord).bin as number
        for (let b = cursor; b < now; b++) {
          folded.set(b, { step: region.steps, epoch: region.epochTime() })
        }
        cursor = now
      }
      for (const p of promised) {
        if (p.bin >= startBin) {
          expect(folded.get(p.bin)).toEqual({ step: p.step, epoch: p.epoch })
          compared++
        }
      }
    }
    expect(compared).toBeGreaterThan(90)
  }, TIMEOUT)
})

describe('the rows of a watched host', () => {
  noWindHooks()

  function watchRun(seed: number, seconds: number, tweak?: (region: Region, star: number, watch: ImpactWatch, step: number) => void): { promised: number; shielded: number; events: number; showers: number } {
    const region = regionWith(seed)
    const star = bornStar(region, 0)
    const watch = new ImpactWatch()
    watch.set(star, 0, false)
    const slots = hazardRow(seed, star).planets.length
    expect(slots).toBeGreaterThan(0)
    let promised = 0
    let shielded = 0
    let events = 0
    let showers = 0
    const steps = Math.round(seconds / DT)
    for (let s = 0; s < steps; s++) {
      tweak?.(region, star, watch, s)
      watch.refresh(region)
      const before = promisesOf(watch)
      const counted = planetLedger(region)?.impacts ?? 0
      region.step()
      const heard = region.events.drain().filter((e): e is Extract<SimEvent, { type: 'planetImpact' }> => e.type === 'planetImpact')
      const due = before.filter((p) => p.hitStep === region.steps)
      const landing = due.filter((p) => !p.shielded)
      expect((planetLedger(region)?.impacts ?? 0) - counted).toBe(landing.length)
      shielded += due.length - landing.length
      promised += landing.length
      events += heard.length
      showers += heard.filter((e) => e.shower).length
      expect(heard.map((e) => [e.index, e.tier, e.bin, e.shower]).sort()).toEqual(landing.map((p) => [p.slot, p.tier, p.bin, p.shower]).sort())
    }
    return { promised, shielded, events, showers }
  }

  test('every planetImpact lands on the step its row promised, for the slot, tier, bin and stream it promised', () => {
    let total = 0
    for (const seed of [seedWithRocky(2, 1), seedWithRocky(2, 6), seedWithRocky(3, 1)]) {
      const run = watchRun(seed, 150)
      total += run.events
      expect(run.promised).toBe(run.events)
    }
    expect(total).toBeGreaterThan(5)
  }, TIMEOUT)

  test('a shower bin raises its rows when the record names it, and they land as shower hits', () => {
    const seed = seedWithRocky(3, 1)
    const row = hazardRow(seed, 1)
    const out = scratchImpacts()
    let target = -1
    for (let bin = 40; bin < 200_000 && target < 0; bin++) {
      const n = impactsInBin(row, bin, 0, true, out)
      for (let k = 0; k < n; k++) {
        target = out[k].shower ? bin : target
      }
    }
    expect(target).toBeGreaterThan(0)
    const region = regionWith(seed)
    const star = bornStar(region, 0)
    const record = recordOf(region, star) as SystemRecord
    region.time = target - 2.5
    record.bin = target - 2
    const watch = new ImpactWatch()
    watch.set(star, 0, false)
    watch.refresh(region)
    expect(promisesOf(watch).some((p) => p.shower)).toBe(false)
    record.showerBin = target
    let sawRow = false
    let showers = 0
    for (let s = 0; s < 200; s++) {
      watch.refresh(region)
      const before = promisesOf(watch)
      sawRow ||= before.some((p) => p.shower && p.bin === target)
      region.step()
      const heard = region.events.drain().filter((e): e is Extract<SimEvent, { type: 'planetImpact' }> => e.type === 'planetImpact')
      const landing = before.filter((p) => p.hitStep === region.steps && !p.shielded)
      expect(heard.map((e) => [e.index, e.tier, e.bin, e.shower]).sort()).toEqual(landing.map((p) => [p.slot, p.tier, p.bin, p.shower]).sort())
      showers += heard.filter((e) => e.shower).length
    }
    expect(sawRow).toBe(true)
    expect(showers).toBeGreaterThan(0)
  }, TIMEOUT)

  test('a shielded hit is a row flagged shielded and is never heard; a never-formed or lost slot is no row', () => {
    const seed = seedWithRocky(3, 1)
    const row = hazardRow(seed, 1)
    const all = row.planets.map((p) => p.index)
    const run = watchRun(seed, 150, (region, star, _watch, step) => {
      const record = recordOf(region, star) as SystemRecord
      if (step === 0) {
        record.never = 1 << all[0]
        record.mask = 1 << all[1]
        record.hand = { climate: 0, comet: 0, struck: -1, shields: [[all[2], 0, 1_000_000, 0, 0]], marks: [] }
      }
    })
    expect(run.shielded).toBeGreaterThan(0)
    expect(run.events).toBeGreaterThan(0)
    const region = regionWith(seed)
    const star = bornStar(region, 0)
    const record = recordOf(region, star) as SystemRecord
    record.never = 1 << all[0]
    record.mask = 1 << all[1]
    const watch = new ImpactWatch()
    watch.set(star, 0, false)
    for (let s = 0; s < 3000; s += 7) {
      for (let k = 0; k < 7; k++) {
        region.step()
      }
      watch.refresh(region)
      expect(promisesOf(watch).every((p) => p.slot !== all[0] && p.slot !== all[1])).toBe(true)
    }
  }, TIMEOUT)

  test('rows are re-derived only when their inputs change: the stamp holds still between folds', () => {
    const seed = seedWithRocky(2, 1)
    const region = regionWith(seed)
    const star = bornStar(region, 0)
    const watch = new ImpactWatch()
    watch.set(star, 0, false)
    for (let s = 0; s < 40; s++) {
      region.step()
    }
    watch.refresh(region)
    const stamp = watch.stamp
    watch.refresh(region)
    watch.refresh(region)
    expect(watch.stamp).toBe(stamp)
    const tail = new ImpactWatch()
    tail.set(star + 1000, 0, false)
    tail.refresh(region)
    expect(tail.count).toBe(0)
  })
})

describe('the impactor draws', () => {
  test('slots and tiers are the schedule’s own, keys are unique in a bin, and the new draws are pinned', () => {
    const seed = 3
    const row = hazardRow(seed, 1)
    const out = scratchImpactors()
    const ref = scratchImpacts()
    let seen = 0
    for (let bin = 0; bin < 400 && seen < 12; bin++) {
      const n = impactorsOfBin(row, bin, 0, bin % 7 === 0, out)
      const m = impactsInBin(row, bin, 0, bin % 7 === 0, ref)
      expect(n).toBe(m)
      expect(n).toBeLessThanOrEqual(2 * BIN_CAP)
      for (let k = 0; k < n; k++) {
        expect([out[k].slot, out[k].tier, out[k].shower]).toEqual([ref[k].slot, ref[k].tier, ref[k].shower])
        expect(out[k].slot).toBeLessThan(TRAIT_SLOTS)
        expect(out[k].approach).toBeGreaterThanOrEqual(0)
        expect(out[k].approach).toBeLessThan(1)
        expect(approachOf(out[k].key)).toBe(out[k].approach)
        expect(sizeKmOf(out[k].tier, out[k].key)).toBe(out[k].sizeKm)
        expect(shapeOf(out[k].key)).toBe(out[k].shape)
        seen++
      }
      expect(new Set(out.slice(0, n).map((i) => i.key)).size).toBe(n)
    }
    expect(seen).toBeGreaterThan(0)
    expect([approachOf(12345), sizeKmOf(3, 12345), sizeKmOf(4, 12345), shapeOf(12345)]).toEqual(PINNED)
    expect(expectedHitsPerBin(row, 5, 0)).toBeGreaterThan(0)
  })
})

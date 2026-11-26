import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { NO_ROGUE, planetLedger, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { bombardSystem } from '../src/features/planetSystems/bombard'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Kind } from '../src/sim/bodies'
import { foldBins, hazardRow } from '../src/systems/bombardment'
import { systemOfStar } from '../src/systems/seed'
import { noWindHooks } from './mass-ledger'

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

function seedWithRocky(min: number): { seed: number; id: number } {
  for (let seed = 1; ; seed++) {
    const planets = systemOfStar(seed, 1).planets.filter((p) => p.composition === 'rocky' || p.composition === 'icy')
    if (planets.length >= min) {
      return { seed, id: 1 }
    }
  }
}

function replay(seed: number, record: SystemRecord, toBin: number): { bin: number; traits: number } {
  const cursor = { bin: Math.floor(record.bornAt ?? 0), traits: 0 }
  foldBins(hazardRow(seed, record.sysId), record.bornAt ?? -Infinity, cursor, toBin, Infinity, -1, record.never ?? 0, null, null)
  return cursor
}

function stepGameSeconds(region: Region, seconds: number): SimEvent[] {
  const out: SimEvent[] = []
  const steps = Math.round(seconds / GAME_SIM.dt)
  for (let s = 0; s < steps; s++) {
    region.step()
    out.push(...region.events.drain())
  }
  return out
}

describe('the bombard system', () => {
  noWindHooks()

  test('a new star folds its closed bins, and its traits equal the pure fold of its schedule up to the cursor', () => {
    const { seed, id } = seedWithRocky(2)
    const region = regionWith(seed)
    const star = bornStar(region, 0)
    expect(star).toBe(id)
    const events = stepGameSeconds(region, 330)
    const record = recordOf(region, star) as SystemRecord
    expect(record.bin).toBeGreaterThanOrEqual(Math.floor(region.time) - 1)
    expect(record.bin).toBeLessThanOrEqual(Math.floor(region.time))
    const pure = replay(seed, record, record.bin as number)
    expect(pure.bin).toBe(record.bin as number)
    expect(record.traits ?? 0).toBe(pure.traits)
    const impacts = events.filter((e): e is Extract<SimEvent, { type: 'planetImpact' }> => e.type === 'planetImpact')
    expect(impacts.length).toBeGreaterThan(0)
    expect(planetLedger(region)?.impacts).toBe(impacts.length)
    expect(impacts.every((e) => e.sysId === star && e.hostId === star && (e.tier === 3 || e.tier === 4))).toBe(true)
    expect(impacts.filter((e) => e.shower)).toHaveLength(0)
    expect(planetLedger(region)?.sterilising).toBe(impacts.filter((e) => e.tier === 4).length)
  }, 120_000)

  test('a save written mid-run resumes to the same records as a run that never stopped', () => {
    const { seed } = seedWithRocky(2)
    const whole = regionWith(seed)
    bornStar(whole, 0)
    stepGameSeconds(whole, 40)
    const snapshot = whole.snapshot()
    const resumed = regionWith(seed)
    resumed.restore(snapshot)
    stepGameSeconds(whole, 80.4)
    stepGameSeconds(resumed, 80.4)
    expect(resumed.component<SystemRecord>(SYSTEM_COMPONENT).entries()).toEqual(whole.component<SystemRecord>(SYSTEM_COMPONENT).entries())
    expect(planetLedger(resumed)).toEqual(planetLedger(whole))
  }, 120_000)

  test('a record from before the schedule replays its history from its birth in stages, quietly, and reaches the pure traits', () => {
    const region = regionWith(5)
    const hosts: number[] = []
    for (let k = 0; k < 300; k++) {
      const id = region.addBody({ kind: Kind.Star, x: 100 * k, y: 0, mass: 12 })
      region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: 10 })
      hosts.push(id)
    }
    region.time = 510
    const heard: number[] = []
    region.events.on('planetImpact', (event) => heard.push(event.bin))
    bombardSystem.update(region, 1)
    const behind = hosts.filter((id) => (recordOf(region, id)?.bin ?? 0) < 510)
    expect(behind.length).toBeGreaterThan(0)
    expect(behind.length).toBeLessThan(hosts.length)
    for (let pass = 0; pass < 8; pass++) {
      bombardSystem.update(region, 1)
    }
    for (const id of hosts) {
      const record = recordOf(region, id) as SystemRecord
      expect(record.bin).toBe(510)
      expect(record.traits ?? 0).toBe(replay(5, record, 510).traits)
    }
    expect(planetLedger(region)?.impacts).toBeGreaterThan(0)
    expect(heard.filter((bin) => bin < 508)).toHaveLength(0)
  })

  test('a record with no birth time starts at the floor rate from the current bin, with no history', () => {
    const region = regionWith(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE })
    region.time = 900.4
    bombardSystem.update(region, 1)
    expect(recordOf(region, id)?.bin).toBe(900)
    expect(recordOf(region, id)?.traits).toBeUndefined()
  })

  test('a lost slot is still folded but never reported, and a hit on a world that is there sets the packed last hit', () => {
    const { seed } = seedWithRocky(2)
    const region = regionWith(seed)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: 0 })
    region.time = 400
    bombardSystem.update(region, 1)
    const record = recordOf(region, id) as SystemRecord
    expect(record.hit).toBeGreaterThan(0)
    const hit = record.hit as number
    expect(Math.floor(hit / 16) - 1).toBeLessThan(400)
    const slot = hit % 8
    expect(systemOfStar(seed, id).planets[slot]).toBeDefined()
    const lostAll: SystemRecord = { sysId: id, mask: 0xff, cut: 0, rogueIdx: NO_ROGUE, bornAt: 0 }
    const second = regionWith(seed)
    const other = second.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    second.component<SystemRecord>(SYSTEM_COMPONENT).set(other, { ...lostAll, sysId: other })
    second.time = 400
    bombardSystem.update(second, 1)
    expect(planetLedger(second)?.impacts).toBe(0)
    expect(recordOf(second, other)?.hit).toBeUndefined()
    expect(recordOf(second, other)?.traits).toBe(record.traits)
  })
})

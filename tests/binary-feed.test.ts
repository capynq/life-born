import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { toFeedRecords, type FeedRecord, type FeedType } from '../src/worker/feed'
import { GAME_SIM, LIMITS } from '../src/config'
import { describeRecord, recordDraft, FeedLog, type FeedWorld } from '../src/ui/feedPolicy'
import { say } from '../src/ui/messages'
import { Kind } from '../src/sim/bodies'
import { TDE } from '../src/config'

function world(holeMass: number): FeedWorld {
  return {
    now: () => 0,
    bodyAt: () => ({ x: 0, y: 0, kind: Kind.BlackHole, sysId: 1, mass: holeMass }),
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: () => 'X',
    planetName: () => 'P',
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
  }
}

function capture(mass: number, tidal: boolean): SimEvent {
  return { type: 'blackHoleCapture', time: 5, holeId: 9, starId: 4, x: 1, y: 2, mass, tidal, angle: 0.75 } as SimEvent
}

describe('binary events reach the feed', () => {
  test('a tidal capture keeps its flag and angle, and reads as a disruption', () => {
    const [record] = toFeedRecords([capture(3, true)], new Map())
    expect(record.extra).toEqual({ tidal: true, angle: 0.75 })
    expect(describeRecord(record, world(TDE.hillsMass - 1)).text).toBe(say('tidalDisruption').text)
  })

  test('a whole swallow reads as a swallow even on a light hole', () => {
    const [record] = toFeedRecords([capture(3, false)], new Map())
    expect(describeRecord(record, world(10)).text).toBe(say('blackHoleSwallows').text)
  })

  test('novae, Type Ia and broken pairs are fed with their system', () => {
    const records = toFeedRecords(
      [
        { type: 'nova', time: 1, id: 7, sysId: 3, x: 0, y: 0, count: 2, core: 2.5 } as SimEvent,
        { type: 'typeIa', time: 2, id: 7, x: 0, y: 0, core: 5 } as SimEvent,
        { type: 'pairBroken', time: 3, id: 7, x: 0, y: 0, cause: 'supernova', regime: 'mid' } as SimEvent,
      ],
      new Map(),
    )
    expect(records.map((r) => r.type)).toEqual(['nova', 'typeIa', 'pairBroken'])
    expect(records[0].extra).toEqual({ sysId: 3, core: 2.5 })
    expect(recordDraft(records[0], world(1)).firstKey).toBe('nova:3')
  })

  test('the first nova is a pinned row and its repeats collapse into one feed line', () => {
    const log = new FeedLog()
    const novae = [
      { type: 'nova', time: 1, id: 7, sysId: 3, x: 0, y: 0, count: 1, core: 2.5 },
      { type: 'nova', time: 400, id: 7, sysId: 3, x: 0, y: 0, count: 2, core: 2.5 },
      { type: 'nova', time: 800, id: 7, sysId: 3, x: 0, y: 0, count: 3, core: 2.5 },
    ] as SimEvent[]
    for (const record of toFeedRecords(novae, new Map())) {
      log.push(recordDraft(record, world(1)))
    }
    expect(log.entries.length).toBe(2)
    expect(log.entries[0].pin).toBe('firstNova')
    expect(log.entries[0].pinned).toBe(true)
    expect(log.entries[1].count).toBe(2)
    expect(log.entries[1].text).toBe(say('novaRepeat', 2).text)
  })
})

describe('pair deaths name the component that died and the one that was lost', () => {
  function pairRegion(seed: number, dustCap: number): Region {
    const region = new Region(seed, GAME_SIM)
      .install(collisionsFeature)
      .install(dustCapFeature)
      .install(accretionFeature)
      .install(stellarEvolutionFeature)
      .install(binariesFeature)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = dustCap
    region.physicsEnabled = true
    return region
  }

  function feedUntil(region: Region, type: FeedType, limit: number): FeedRecord[] {
    const records: FeedRecord[] = []
    while (!records.some((r) => r.type === type) && region.time < limit) {
      region.step()
      records.push(...toFeedRecords(region.events.drain(), new Map()))
    }
    return records
  }

  test('a pair supernova reports which component died and which was lost', () => {
    const region = pairRegion(7, 1000)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 2, vy: 1, mass: 90 })
    attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
    setFuel(region, id, 0.995)
    const records = feedUntil(region, 'pairBroken', 60)
    const died = records.find((r) => r.type === 'starDied' && r.extra?.pair === true)
    const broken = records.find((r) => r.type === 'pairBroken')
    expect(died?.extra).toEqual({ end: 'blackHole', supernova: true, pair: true, which: 0 })
    expect(broken?.extra?.lost).toBe(died?.extra?.which)
  }, 60_000)

  test('Type Ia reports the dwarf as lost', () => {
    const region = pairRegion(7, 1000)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 2, vy: 1, mass: 8.5 })
    attachPair(region, id, { regime: 'close', a0: 0.05, e: 0, mA: 5.5, mB: 3 })
    const record = region.component<PairRecord>(BINARY_COMPONENT).get(id)
    if (record === undefined) {
      throw new Error('pair record missing')
    }
    record.deadA = true
    record.stage = 'accreting'
    record.core = 5.2
    setFuel(region, id, 0.1)
    const records = feedUntil(region, 'typeIa', 10)
    const broken = records.find((r) => r.type === 'pairBroken')
    expect(records.some((r) => r.type === 'typeIa')).toBe(true)
    expect(broken?.extra?.lost).toBe(0)
  }, 60_000)
})

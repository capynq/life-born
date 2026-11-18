import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { toFeedRecords } from '../src/worker/feed'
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

  test('repeat novae from one white dwarf system collapse into one feed line', () => {
    const log = new FeedLog()
    const novae = [
      { type: 'nova', time: 1, id: 7, sysId: 3, x: 0, y: 0, count: 1, core: 2.5 },
      { type: 'nova', time: 400, id: 7, sysId: 3, x: 0, y: 0, count: 2, core: 2.5 },
      { type: 'nova', time: 800, id: 7, sysId: 3, x: 0, y: 0, count: 3, core: 2.5 },
    ] as SimEvent[]
    for (const record of toFeedRecords(novae, new Map())) {
      log.push(recordDraft(record, world(1)))
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].count).toBe(3)
    expect(log.entries[0].text).toBe(say('novaRepeat', 3).text)
  })
})

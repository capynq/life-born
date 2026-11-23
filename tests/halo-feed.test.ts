import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { toFeedRecords, type FeedRecord } from '../src/worker/feed'
import { FeedLog, galaxyDraft, recordDraft, tierOfRecord, toastDraft, type FeedWorld } from '../src/ui/feedPolicy'
import { retextEntry } from '../src/ui/feedText'
import { REPEAT_WINDOW_S } from '../src/ui/feedTypes'
import { say } from '../src/ui/messages'
import { ToastPolicy } from '../src/ui/toastPolicy'
import { HaloPairs, HALO_PAIR_WINDOW_S } from '../src/galaxies/haloPairs'
import { GalaxyTracker, type GalaxyEvent } from '../src/galaxies/tracker'
import type { GalaxySource } from '../src/galaxies/cluster'
import { Kind } from '../src/sim/bodies'

const NAMES: Record<number, string> = { 1: 'Vorlor', 2: 'Kelran', 3: 'Ashmo' }
const GALAXY_OF_BODY: Record<number, string> = { 10: 'Vorlor', 20: 'Kelran' }

function world(overrides: Partial<FeedWorld> = {}): FeedWorld {
  return {
    now: () => 0,
    bodyAt: () => undefined,
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: () => '',
    planetName: () => '',
    haloName: (uid) => NAMES[uid],
    galaxyNameOfBody: (id) => GALAXY_OF_BODY[id],
    ...overrides,
  }
}

function holesEvent(central: boolean, keepId = 10, lostId = 20): SimEvent {
  return { type: 'holesMerged', time: 100, keepId, lostId, x: 5, y: -3, massKeep: 800, massLost: 300, central } as SimEvent
}

const haloEncounter: SimEvent = { type: 'haloEncounter', time: 50, aUid: 1, bUid: 2, x: 4, y: 6 }
const haloMerged: SimEvent = { type: 'halosMerged', time: 60, keepUid: 1, lostUid: 2, massKeep: 7000, massLost: 900 }

function recordsOf(events: SimEvent[]): FeedRecord[] {
  return toFeedRecords(events, new Map())
}

describe('halo feed records', () => {
  test('the three events become feed records with their ids and masses', () => {
    const records = recordsOf([haloEncounter, haloMerged, holesEvent(true)])
    expect(records.map((r) => r.type)).toEqual(['haloEncounter', 'halosMerged', 'holesMerged'])
    expect(records[0]).toMatchObject({ subjectId: 1, otherId: 2, x: 4, y: 6 })
    expect(records[1]).toMatchObject({ subjectId: 1, otherId: 2, value: 7900 })
    expect(records[2]).toMatchObject({ subjectId: 10, otherId: 20, value: 1100, extra: { central: true } })
  })

  test('a hole merge without the central flag is recorded as not central', () => {
    const [record] = recordsOf([holesEvent(false)])
    expect(record.extra).toEqual({ central: false })
  })
})

describe('halo feed tiers', () => {
  test('encounters and named halo merges are notable, central hole merges critical, small joins routine', () => {
    const w = world()
    const [encounter, merged, central, small] = recordsOf([haloEncounter, haloMerged, holesEvent(true), holesEvent(false)])
    expect(tierOfRecord(encounter, w)).toBe('notable')
    expect(tierOfRecord(merged, w)).toBe('notable')
    expect(tierOfRecord(central, w)).toBe('critical')
    expect(tierOfRecord(small, w)).toBe('routine')
  })

  test('a halo merge with an unknown side is a small join and routine', () => {
    const w = world({ haloName: (uid) => (uid === 1 ? 'Vorlor' : undefined) })
    const [, merged] = recordsOf([haloEncounter, haloMerged])
    expect(tierOfRecord(merged, w)).toBe('routine')
    expect(recordDraft(merged, w).text).toBe(say('haloSmallJoin').text)
  })
})

describe('halo feed texts', () => {
  test('encounter, merge and central merge read as the design says', () => {
    const w = world()
    const [encounter, merged, central] = recordsOf([haloEncounter, haloMerged, holesEvent(true)])
    expect(recordDraft(encounter, w).text).toBe('Vorlor and Kelran begin to merge')
    expect(recordDraft(merged, w).text).toBe('Vorlor and Kelran have merged')
    expect(recordDraft(central, w).text).toBe('Vorlor and Kelran · central black holes merge')
  })

  test('a central merge inside one galaxy names it once, and an unnamed one falls back', () => {
    const same = world({ galaxyNameOfBody: () => 'Vorlor' })
    const [central] = recordsOf([holesEvent(true, 10, 11)])
    expect(recordDraft(central, same).text).toBe('Vorlor · central black holes merge')
    expect(recordDraft(central, world({ galaxyNameOfBody: () => undefined })).text).toBe('The central black holes merge')
  })

  test('central merges of different holes in one galaxy collapse into one counted row after the pinned first', () => {
    const w = world({ galaxyNameOfBody: (id) => (id < 100 ? 'Vorlor' : 'Kelran') })
    const log = new FeedLog()
    const merge = (hole: number, time: number): FeedRecord => ({ ...recordsOf([holesEvent(true, hole, hole + 1)])[0], time })
    for (const [hole, time] of [[10, 100], [12, 200], [14, 300], [16, 400], [110, 450]] as const) {
      log.push(recordDraft(merge(hole, time), w))
    }
    expect(log.entries.map((e) => [e.text, e.count])).toEqual([
      ['Vorlor · central black holes merge', 1],
      ['Vorlor · central black holes merge', 3],
      ['Kelran · central black holes merge', 1],
    ])
  })

  test('rows logged before the galaxy was known join their galaxy once named', () => {
    let names: Record<number, string> = {}
    const w = world({ galaxyNameOfBody: (id) => names[id] })
    const log = new FeedLog()
    for (const [hole, time] of [[10, 100], [12, 200], [14, 300]] as const) {
      log.push(recordDraft({ ...recordsOf([holesEvent(true, hole, hole + 1)])[0], time }, w))
    }
    expect(log.entries.length).toBe(3)
    expect(log.mergeRetexted()).toBe(false)
    names = { 10: 'Vorlor', 12: 'Vorlor', 14: 'Kelran' }
    for (const entry of log.entries) {
      retextEntry(entry, w)
    }
    expect(log.mergeRetexted()).toBe(true)
    expect(log.entries.map((e) => [e.text, e.count])).toEqual([
      ['Vorlor · central black holes merge', 1],
      ['Vorlor · central black holes merge', 1],
      ['Kelran · central black holes merge', 1],
    ])
  })

  test('a repeat of the same galaxy outside the repeat window stays its own row', () => {
    const w = world({ galaxyNameOfBody: () => 'Vorlor' })
    const log = new FeedLog()
    for (const time of [100, 200, 200 + REPEAT_WINDOW_S + 1]) {
      log.push(recordDraft({ ...recordsOf([holesEvent(true, 10, 11)])[0], time }, w))
    }
    expect(log.entries.map((e) => e.count)).toEqual([1, 1, 1])
  })

  test('routine hole merges collapse into one counted line', () => {
    const w = world()
    const log = new FeedLog()
    const records = recordsOf([holesEvent(false, 30, 31), holesEvent(false, 32, 33), holesEvent(false, 34, 35)])
    for (const r of records) {
      log.push(recordDraft({ ...r, time: 100 }, w))
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].count).toBe(3)
    expect(log.entries[0].text).toBe('3 black holes merge')
  })
})

describe('central merge toast', () => {
  test('only central hole merges toast; encounters, named merges and small merges stay out', () => {
    const policy = new ToastPolicy()
    const names = { galaxyNameOfBody: (id: number) => GALAXY_OF_BODY[id] }
    expect(policy.onEvent(haloEncounter, 0, undefined, names)).toEqual([])
    expect(policy.onEvent(haloMerged, 0, undefined, names)).toEqual([])
    expect(policy.onEvent(holesEvent(false), 0, undefined, names)).toEqual([])
  })

  test('a central merge toasts with the galaxy names, then is rate-limited', () => {
    const policy = new ToastPolicy()
    const names = { galaxyNameOfBody: (id: number) => GALAXY_OF_BODY[id] }
    const first = policy.onEvent(holesEvent(true), 10, undefined, names)
    expect(first.map((m) => m.text)).toEqual(['Vorlor and Kelran · central black holes merge'])
    expect(policy.onEvent(holesEvent(true), 4000, undefined, names)).toEqual([])
    expect(policy.onEvent(holesEvent(true), 5010, undefined, names).length).toBe(1)
  })

  test('the central toast is not copied into the feed a second time', () => {
    const message = say('centralHolesMerge', 'Vorlor', 'Kelran')
    expect(toastDraft(message, 0)).toBeNull()
  })

  test('galaxy names come from the halo mapping for merges too', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(recordsOf([haloMerged])[0], w))
    expect(log.entries[0].tier).toBe('notable')
    expect(galaxyDraft({ type: 'merged', into: 'Vorlor', absorbed: 'Kelran' }, w).tier).toBe('critical')
  })
})

describe('halo pair duplicates', () => {
  test('a tracker merge of the same pair is dropped once, within the hold window', () => {
    const pairs = new HaloPairs()
    pairs.note('Kelran', 'Vorlor', 100)
    const merged = { type: 'merged' as const, into: 'Vorlor', absorbed: 'Kelran' }
    expect(pairs.filter([merged], 100 + HALO_PAIR_WINDOW_S, true)).toEqual([])
    expect(pairs.filter([merged], 110, true)).toEqual([merged])
  })

  test('the window covers the tracker hold, and a note expires after it', () => {
    expect(HALO_PAIR_WINDOW_S).toBeGreaterThanOrEqual(60 + 30 * 16)
    const pairs = new HaloPairs()
    pairs.note('Vorlor', 'Kelran', 100)
    const merged = { type: 'merged' as const, into: 'Vorlor', absorbed: 'Kelran' }
    expect(pairs.filter([merged], 100 + HALO_PAIR_WINDOW_S + 1, true)).toEqual([merged])
  })

  test('absorptions of the same pair are dropped too, while other pairs and inert rows pass', () => {
    const pairs = new HaloPairs()
    pairs.note('Vorlor', 'Kelran', 100)
    const absorbed = { type: 'absorbed' as const, into: 'Kelran', absorbed: 'Vorlor' }
    const other = { type: 'merged' as const, into: 'Ashmo', absorbed: 'Vorlor' }
    expect(pairs.filter([absorbed, other], 110, true)).toEqual([other])
    pairs.note('Vorlor', 'Kelran', 200)
    expect(pairs.filter([absorbed], 210, false)).toEqual([absorbed])
  })

  test('formation lines are never suppressed', () => {
    const pairs = new HaloPairs()
    pairs.note('Vorlor', 'Kelran', 100)
    const formed = { type: 'formed' as const, name: 'Vorlor' }
    expect(pairs.filter([formed], 100, true)).toEqual([formed])
  })

  test('a held merge from the real tracker, after a halo merge, is announced once', () => {
    const source = twoClusters()
    const tracker = new GalaxyTracker(7)
    let groups: number[][] = [range(0, 20), range(20, 40)]
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    let time = 0
    let clock = 0
    const tick = (): GalaxyEvent[] => {
      time += 1
      clock += 2000
      return tracker.observe(source, time, clock) ?? []
    }
    for (let k = 0; k < 40; k++) {
      tick()
    }
    const [into, absorbed] = tracker.list.map((g) => g.name)
    expect(tracker.list.length).toBe(2)
    groups = [range(0, 40)]
    const pairs = new HaloPairs()
    pairs.note(into, absorbed, time)
    let suppressed = 0
    let raw = 0
    for (let k = 0; k < 300; k++) {
      const events = tick()
      raw += events.filter((e) => e.type === 'merged').length
      suppressed += events.filter((e) => e.type === 'merged').length - pairs.filter(events, time, true).filter((e) => e.type === 'merged').length
    }
    expect(raw).toBe(1)
    expect(suppressed).toBe(1)
  })
})

function twoClusters(): GalaxySource {
  const n = 40
  const x = Array.from({ length: n }, (_, i) => (i < 20 ? (i % 5) * 3 : 100 + ((i - 20) % 5) * 3))
  const y = Array.from({ length: n }, (_, i) => Math.floor((i % 20) / 5) * 3)
  return {
    count: n,
    id: Array.from({ length: n }, (_, i) => i),
    kind: new Array(n).fill(Kind.Star),
    x,
    y,
    vx: new Array(n).fill(0),
    vy: new Array(n).fill(0),
    mass: new Array(n).fill(1),
    age: new Array(n).fill(1),
  }
}

function range(a: number, b: number): number[] {
  return Array.from({ length: b - a }, (_, k) => a + k)
}

import { describe, expect, test } from 'bun:test'
import { GalaxyChronicle, SAMPLE_RING, TYPE_HOLD_S, type ChronicleEntry, type ChronicleRow } from '../src/galaxies/chronicle'
import type { GalaxyEvent } from '../src/galaxies/tracker'
import { HOLE_STATE } from '../src/features/smbh'
import { FeedLog, chronicleDraft, describeRecord, type FeedWorld } from '../src/ui/feedPolicy'
import { GalaxyFirstToasts } from '../src/ui/toastPolicy'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { toFeedRecords, type FeedRecord } from '../src/worker/feed'

const RUN_S = 16

function row(uid: number, over: Partial<ChronicleRow> = {}): ChronicleRow {
  return { uid, name: `G${uid}`, stars: 50, born: 0, mass: 1000, type: 'IRREGULAR', hole: -1, holeState: HOLE_STATE.none, ...over }
}

function world(): FeedWorld {
  return {
    now: () => 0,
    bodyAt: () => undefined,
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: (id) => `LB-${id}`,
    planetName: (id, index) => `LB-${id} ${index}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => 'Fenosa',
  }
}

function memoryStore(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    get: (key) => map.get(key) ?? null,
    set: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('galaxy chronicle samples', () => {
  test('the ring halves when full and still spans the whole life', () => {
    const chronicle = new GalaxyChronicle()
    const runs = 3 * SAMPLE_RING
    for (let i = 0; i < runs; i++) {
      chronicle.observe(i * RUN_S, [row(1, { stars: 50 + (i % 5) })])
    }
    const view = chronicle.view(1)
    expect(view).toBeDefined()
    const samples = view?.samples ?? []
    expect(samples.length).toBeLessThanOrEqual(SAMPLE_RING)
    expect(samples.length).toBeGreaterThan(SAMPLE_RING / 2)
    expect(samples[0].t).toBe(0)
    expect(samples[samples.length - 1].t).toBe((runs - 1) * RUN_S)
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].t).toBeGreaterThan(samples[i - 1].t)
    }
  })
})

describe('galaxy chronicle type changes', () => {
  test('a new type must hold for the hold time before it is logged', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { type: 'IRREGULAR' })])
    expect(chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])).toEqual([])
    expect(chronicle.observe(RUN_S + TYPE_HOLD_S - RUN_S, [row(1, { type: 'DISC' })])).toEqual([])
    const settled = chronicle.observe(RUN_S + TYPE_HOLD_S, [row(1, { type: 'DISC' })])
    expect(settled).toEqual([{ kind: 'type', time: RUN_S + TYPE_HOLD_S, uid: 1, name: 'G1', from: 'IRREGULAR', to: 'DISC' }])
    expect(chronicle.view(1)?.typeSince).toBe(RUN_S + TYPE_HOLD_S)
  })

  test('a flicker that returns before the hold produces no entry', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { type: 'IRREGULAR' })])
    chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])
    expect(chronicle.observe(50, [row(1, { type: 'IRREGULAR' })])).toEqual([])
    expect(chronicle.observe(300, [row(1, { type: 'IRREGULAR' })])).toEqual([])
    expect(chronicle.view(1)?.timeline.map((e) => e.kind)).toEqual(['born'])
  })

  test('a flip back within the wobble window drops both changes and keeps the original since', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { type: 'IRREGULAR' })])
    chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])
    expect(chronicle.observe(RUN_S + TYPE_HOLD_S, [row(1, { type: 'DISC' })])).toEqual([expect.objectContaining({ kind: 'type', to: 'DISC' })])
    const back = 200
    chronicle.observe(back, [row(1, { type: 'IRREGULAR' })])
    expect(chronicle.observe(back + TYPE_HOLD_S, [row(1, { type: 'IRREGULAR' })])).toEqual([])
    const view = chronicle.view(1)
    expect(view?.type).toBe('IRREGULAR')
    expect(view?.typeSince).toBe(0)
    expect(view?.timeline.map((e) => e.kind)).toEqual(['born'])
  })

  test('a change after the wobble window logs normally', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { type: 'IRREGULAR' })])
    chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])
    chronicle.observe(RUN_S + TYPE_HOLD_S, [row(1, { type: 'DISC' })])
    const later = 1000
    chronicle.observe(later, [row(1, { type: 'IRREGULAR' })])
    const logged = chronicle.observe(later + TYPE_HOLD_S, [row(1, { type: 'IRREGULAR' })])
    expect(logged).toEqual([{ kind: 'type', time: later + TYPE_HOLD_S, uid: 1, name: 'G1', from: 'DISC', to: 'IRREGULAR' }])
  })
})

describe('galaxy chronicle merges', () => {
  test('the heir gets a merge entry and the absorbed galaxy is archived by uid', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { name: 'Fenosa' }), row(2, { name: 'Orin' })])
    const merged: GalaxyEvent = { type: 'merged', into: 'Fenosa', absorbed: 'Orin' }
    const entries = chronicle.observe(RUN_S, [row(1, { name: 'Fenosa' })], [merged])
    expect(entries).toEqual([{ kind: 'merge', time: RUN_S, uid: 1, name: 'Fenosa', absorbed: 'Orin', absorbedUid: 2 }])
    const archived = chronicle.view(2)
    expect(archived?.archived).toBe(true)
    expect(archived?.name).toBe('Orin')
    expect(chronicle.view(1)?.timeline.at(-1)).toEqual(entries[0])
  })

  test('the archive is capped', () => {
    const chronicle = new GalaxyChronicle()
    const many = Array.from({ length: 80 }, (_, i) => row(100 + i, { name: `S${i}` }))
    chronicle.observe(0, many)
    chronicle.observe(RUN_S, [])
    expect(chronicle.view(100)).toBeUndefined()
    expect(chronicle.view(179)?.archived).toBe(true)
  })
})

describe('galaxy chronicle starbursts', () => {
  test('a rise far above the trailing mean is a burst; steady growth is not', () => {
    const chronicle = new GalaxyChronicle()
    let stars = 100
    const all: ChronicleEntry[] = []
    for (let i = 0; i < 20; i++) {
      stars += 1
      all.push(...chronicle.observe(i * RUN_S, [row(1, { stars, born: 1 })]))
    }
    expect(all.filter((e) => e.kind === 'burst')).toEqual([])
    stars += 30
    const burst = chronicle.observe(20 * RUN_S, [row(1, { stars, born: 30 })])
    expect(burst).toEqual([{ kind: 'burst', time: 20 * RUN_S, uid: 1, name: 'G1', births: 30 }])
  })

  test('a merge that brings in old stars is not a starburst', () => {
    const chronicle = new GalaxyChronicle()
    for (let i = 0; i < 20; i++) {
      chronicle.observe(i * RUN_S, [row(1, { stars: 100 + i, born: 1 })])
    }
    const merged = chronicle.observe(20 * RUN_S, [row(1, { stars: 140, born: 0 })], [{ type: 'merged', into: 'G1', absorbed: 'Orin' }])
    expect(merged.filter((e) => e.kind === 'burst')).toEqual([])
    expect(merged.filter((e) => e.kind === 'merge')).toHaveLength(1)
  })

  test('stars that drift into a galaxy without being born are not a starburst', () => {
    const chronicle = new GalaxyChronicle()
    for (let i = 0; i < 20; i++) {
      chronicle.observe(i * RUN_S, [row(1, { stars: 100 + i, born: 1 })])
    }
    expect(chronicle.observe(20 * RUN_S, [row(1, { stars: 160, born: 0 })]).filter((e) => e.kind === 'burst')).toEqual([])
  })
})

describe('galaxy chronicle core', () => {
  test('a sustained quasar wind is one core awakens, not one per wind', () => {
    const chronicle = new GalaxyChronicle()
    const holed = (state: number): ChronicleRow => row(1, { hole: 9, holeState: state })
    chronicle.observe(0, [holed(HOLE_STATE.belowTarget)])
    const entries: ChronicleEntry[] = []
    for (let i = 1; i <= 20; i++) {
      entries.push(...chronicle.observe(i * RUN_S, [holed(HOLE_STATE.belowTarget)], [], [{ hole: 9, time: i * RUN_S }]))
    }
    expect(entries).toEqual([{ kind: 'core', time: RUN_S, uid: 1, name: 'G1', awake: true }])
    const quiet = chronicle.observe(RUN_S * 20 + 400, [holed(HOLE_STATE.belowTarget)])
    expect(quiet).toEqual([expect.objectContaining({ kind: 'core', awake: false })])
  })

  test('a wind record stream produces one feed record per awakening', () => {
    const winds = Array.from({ length: 21 }, (_, i) => ({
      type: 'quasarWind' as const,
      holeId: 9,
      mass: 1,
      meals: 1,
      x: 0,
      y: 0,
      time: i * RUN_S,
    }))
    const records = toFeedRecords(winds, new Map(), new Map())
    expect(records.map((r) => r.type)).toEqual(['quasarWind'])
    const again = toFeedRecords([{ ...winds[0], time: 1000 }], new Map(), new Map([[9, 0]]))
    expect(again).toHaveLength(1)
  })
})

describe('galaxy chronicle serialisation', () => {
  test('toJSON and fromJSON round trip', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { name: 'Fenosa' }), row(2, { name: 'Orin' })])
    chronicle.observe(RUN_S, [row(1, { name: 'Fenosa', stars: 60, type: 'DISC' })], [{ type: 'merged', into: 'Fenosa', absorbed: 'Orin' }])
    chronicle.observe(2 * RUN_S, [row(1, { name: 'Fenosa', stars: 60, type: 'DISC' })])
    const json = JSON.parse(JSON.stringify(chronicle.toJSON()))
    const restored = GalaxyChronicle.fromJSON(json)
    expect(JSON.parse(JSON.stringify(restored.toJSON()))).toEqual(json)
    expect(restored.view(2)?.archived).toBe(true)
    const next = restored.observe(3 * RUN_S, [row(1, { name: 'Fenosa', stars: 60, type: 'DISC' })])
    expect(next).toEqual([])
  })
})

describe('galaxy firsts', () => {
  test('the first-pins keep the first entry of each kind with time, place and subject', () => {
    const log = new FeedLog()
    const w = world()
    const disc = (time: number): ChronicleEntry => ({ kind: 'type', time, uid: 4, name: 'Fenosa', from: 'IRREGULAR', to: 'DISC' })
    const first = log.push(chronicleDraft(disc(10), w)!)
    const second = log.push(chronicleDraft(disc(500), w)!)
    expect(first.pinned).toBe(true)
    expect(first.pin).toBe('firstDisc')
    expect(first.time).toBe(10)
    expect(first.subject).toEqual({ kind: 'galaxy', id: 4, uid: 4 })
    expect(second.pinned).toBe(false)

    const quasar: FeedRecord = { type: 'quasarWind', time: 42, subjectId: 9, otherId: -1, x: 3, y: 5, value: 1, extra: { meals: 1 } }
    expect(describeRecord(quasar, w).text).toBe("Fenosa's core awakens")
    const pinnedQuasar = log.push({ tier: 'notable', text: 'x', time: 42, subject: { kind: 'star', id: 9 }, x: 3, y: 5, pin: 'firstQuasar', source: 'sim' })
    expect(pinnedQuasar.pinned).toBe(true)
    expect(log.push({ tier: 'notable', text: 'x', time: 99, subject: { kind: 'none', id: -1 }, pin: 'firstMerger', source: 'galaxy' }).pinned).toBe(true)
  })

  test('chronicle entries map to log lines only for disc changes and bursts', () => {
    const w = world()
    const burst: ChronicleEntry = { kind: 'burst', time: 5, uid: 4, name: 'Fenosa', births: 30 }
    expect(chronicleDraft(burst, w)?.text).toBe('Fenosa is bursting with new stars')
    const merge: ChronicleEntry = { kind: 'merge', time: 5, uid: 4, name: 'Fenosa', absorbed: 'Orin', absorbedUid: 2 }
    expect(chronicleDraft(merge, w)).toBeNull()
    const spiral: ChronicleEntry = { kind: 'type', time: 5, uid: 4, name: 'Fenosa', from: 'DISC', to: 'SPIRAL' }
    expect(chronicleDraft(spiral, w)?.text).toBe('Fenosa becomes a spiral galaxy')
    expect(chronicleDraft(spiral, w)?.pin).toBe('firstDisc')
    const elliptical: ChronicleEntry = { kind: 'type', time: 6, uid: 4, name: 'Fenosa', from: 'DISC', to: 'ELLIPTICAL' }
    expect(chronicleDraft(elliptical, w)?.pin).toBeUndefined()
  })

  test('galaxy firsts toast once each and never as routine chatter', () => {
    const toasts = new GalaxyFirstToasts(memoryStore())
    const disc: ChronicleEntry = { kind: 'type', time: 1, uid: 4, name: 'Fenosa', from: 'IRREGULAR', to: 'DISC' }
    expect(toasts.observe([disc], 0).map((m) => m.key)).toEqual(['firstDisc'])
    expect(toasts.observe([{ ...disc, time: 2000 }], 10000)).toEqual([])
    const burst: ChronicleEntry = { kind: 'burst', time: 3, uid: 4, name: 'Fenosa', births: 30 }
    expect(toasts.observe([burst], 20000)).toEqual([])
    const core: ChronicleEntry = { kind: 'core', time: 4, uid: 4, name: 'Fenosa', awake: true }
    expect(toasts.observe([core], 30000).map((m) => m.key)).toEqual(['firstQuasar'])
  })
})

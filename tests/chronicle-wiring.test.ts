import { describe, expect, test } from 'bun:test'
import { GalaxyChronicle, TYPE_HOLD_S, type ChronicleRow } from '../src/galaxies/chronicle'
import type { GalaxyEvent } from '../src/galaxies/tracker'
import { HOLE_STATE } from '../src/features/smbh'
import { FeedLog, chronicleDrafts, type FeedWorld } from '../src/ui/feedPolicy'
import { GalaxyFirstToasts } from '../src/ui/toastPolicy'
import type { KeyValueStorage } from '../src/ui/onboarding'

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
    galaxyAt: (uid) => ({ x: uid, y: 0 }),
    galaxyUid: () => undefined,
    designation: (id) => `LB-${id}`,
    planetName: (id, index) => `LB-${id} ${index}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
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

function settleDisc(chronicle: GalaxyChronicle, uid: number, from: number): ReturnType<GalaxyChronicle['observe']> {
  chronicle.observe(from, [row(uid, { type: 'IRREGULAR' })])
  chronicle.observe(from + RUN_S, [row(uid, { type: 'DISC' })])
  return chronicle.observe(from + RUN_S + TYPE_HOLD_S, [row(uid, { type: 'DISC' })])
}

describe('chronicle feed wiring', () => {
  test('a disc change becomes a feed row, and only the first disc is pinned', () => {
    const chronicle = new GalaxyChronicle()
    const log = new FeedLog()
    chronicle.observe(0, [row(1)])
    const first = chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])
    expect(first).toEqual([])
    const settled = chronicle.observe(RUN_S + TYPE_HOLD_S, [row(1, { type: 'DISC' })])
    for (const draft of chronicleDrafts(settled, world())) {
      log.push(draft)
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].pin).toBe('firstDisc')
    expect(log.entries[0].pinned).toBe(true)
    expect(log.entries[0].text).toBe('G1 becomes a disc galaxy')

    for (const draft of chronicleDrafts(settleDisc(chronicle, 2, 100), world())) {
      log.push(draft)
    }
    const later = log.entries.filter((e) => e.pin === 'firstDisc')
    expect(later.map((e) => e.pinned)).toEqual([true, false])
  })

  test('the first merger pins once: the tracker row, or the chronicle merge when a halo row covered it', () => {
    const chronicle = new GalaxyChronicle()
    chronicle.observe(0, [row(1, { name: 'Fenosa' }), row(2, { name: 'Orin' })])
    const merged: GalaxyEvent = { type: 'merged', into: 'Fenosa', absorbed: 'Orin' }
    const entries = chronicle.observe(RUN_S, [row(1, { name: 'Fenosa' })], [merged])
    expect(entries.map((e) => e.kind)).toEqual(['merge'])
    expect(chronicleDrafts(entries, world(), true)).toEqual([])
    const fallback = chronicleDrafts(entries, world())
    expect(fallback.map((d) => d.pin)).toEqual(['firstMerger'])
    expect(chronicleDrafts([...entries, ...entries], world()).map((d) => d.pin)).toEqual(['firstMerger'])
  })
})

describe('galaxy first toasts in the chronicle wiring', () => {
  test('the first disc toasts once, and a later disc stays silent', () => {
    const chronicle = new GalaxyChronicle()
    const toasts = new GalaxyFirstToasts(memoryStore())
    chronicle.observe(0, [row(1)])
    const first = chronicle.observe(RUN_S, [row(1, { type: 'DISC' })])
    const firstSettled = chronicle.observe(RUN_S + TYPE_HOLD_S, [row(1, { type: 'DISC' })])
    expect(toasts.observe([...first, ...firstSettled], 0).map((m) => m.key)).toEqual(['firstDisc'])

    chronicle.observe(3000, [row(2)])
    const second = chronicle.observe(3000 + RUN_S, [row(2, { type: 'DISC' })])
    const secondSettled = chronicle.observe(3000 + RUN_S + TYPE_HOLD_S, [row(2, { type: 'DISC' })])
    expect(toasts.observe([...second, ...secondSettled], 100000)).toEqual([])
  })

  test('a fresh store toasts again, so the once-only memory lives in storage', () => {
    const store = memoryStore()
    const entries = [{ kind: 'type' as const, time: 10, uid: 1, name: 'G1', from: 'IRREGULAR' as const, to: 'DISC' as const }]
    expect(new GalaxyFirstToasts(store).observe(entries, 0).length).toBe(1)
    expect(new GalaxyFirstToasts(store).observe(entries, 0)).toEqual([])
  })
})

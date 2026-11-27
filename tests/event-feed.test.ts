import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import type { FeedTier } from '../src/ui/feedPolicy'
import { say } from '../src/ui/messages'
import {
  BURST_WINDOW,
  FEED_CAPACITY,
  FeedLog,
  WORLD_CHECK_MS,
  WORLD_COOLDOWN_MS,
  WorldWatch,
  findHostStar,
  galaxyDraft,
  noSubject,
  passesFilter,
  recordDraft,
  refreshEntry,
  resolveSubject,
  toastDraft,
  tierOfRecord,
  type BodyPoint,
  type FeedDraft,
  type FeedFilter,
  type FeedWorld,
} from '../src/ui/feedPolicy'

interface FakeWorld extends FeedWorld {
  bodies: Map<number, BodyPoint>
  habitableSystems: Set<number>
  hosts: Map<number, number>
  galaxies: Map<number, { x: number; y: number }>
  clock: number
}

function world(): FakeWorld {
  const w: FakeWorld = {
    bodies: new Map(),
    habitableSystems: new Set(),
    hosts: new Map(),
    galaxies: new Map(),
    clock: 0,
    now: () => w.clock,
    bodyAt: (id) => w.bodies.get(id),
    hostStarOf: (sysId) => w.hosts.get(sysId),
    systemHabitable: (sysId) => w.habitableSystems.has(sysId),
    galaxyAt: (uid) => w.galaxies.get(uid),
    galaxyUid: (name) => (name === 'Andromeda' ? 7 : undefined),
    designation: (id) => `LB-${id}`,
    planetName: (id, index) => `LB-${id} ${'bcdef'[index] ?? 'z'}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
  }
  w.bodies.set(10, { x: 1, y: 2, kind: Kind.Star, sysId: 10 })
  w.bodies.set(11, { x: 5, y: 6, kind: Kind.Planet, sysId: 11 })
  w.bodies.set(12, { x: 7, y: 8, kind: Kind.BlackHole, sysId: 12 })
  w.bodies.set(13, { x: 9, y: 9, kind: Kind.Star, sysId: 13 })
  return w
}

function rec(type: FeedType, over: Partial<FeedRecord> = {}): FeedRecord {
  return { type, time: 100, subjectId: 1, otherId: -1, x: 3, y: 4, value: 0, ...over }
}

function draft(over: Partial<FeedDraft> = {}): FeedDraft {
  return { tier: 'routine', text: 'x', time: 0, subject: noSubject(), source: 'sim', ...over }
}

describe('tier classification', () => {
  test('every record type maps to its tier', () => {
    const w = world()
    const table: [FeedRecord, FeedTier][] = [
      [rec('starBorn'), 'routine'],
      [rec('starDied', { extra: { end: 'blackHole', supernova: false } }), 'notable'],
      [rec('starDied', { extra: { end: 'neutronStar', supernova: true } }), 'notable'],
      [rec('starDied', { extra: { end: 'whiteDwarf', supernova: false } }), 'routine'],
      [rec('starDied', { extra: { end: 'neutronStar', supernova: false } }), 'routine'],
      [rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star } }), 'routine'],
      [rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), 'routine'],
      [rec('blackHoleJet', { subjectId: 12 }), 'routine'],
      [rec('planetStripped', { subjectId: 50, otherId: 11, value: 1 }), 'routine'],
      [rec('rogueAbsorbed', { subjectId: 11, otherId: 10 }), 'routine'],
      [rec('rogueAbsorbed', { subjectId: 11, otherId: 12 }), 'routine'],
      [rec('rogueAbsorbed', { subjectId: 11, otherId: 99 }), 'routine'],
      [rec('capGrew', { value: 420 }), 'routine'],
    ]
    for (const [record, tier] of table) {
      expect(tierOfRecord(record, w)).toBe(tier)
    }
  })

  test('a stripped planet from a habitable system is critical', () => {
    const w = world()
    w.habitableSystems.add(50)
    expect(tierOfRecord(rec('planetStripped', { subjectId: 50, otherId: 11, value: 0 }), w)).toBe('critical')
    expect(tierOfRecord(rec('planetStripped', { subjectId: 51, otherId: 11, value: 0 }), w)).toBe('routine')
  })

  test('the galaxy merger is critical, formation notable, dispersal routine', () => {
    const w = world()
    expect(galaxyDraft({ type: 'merged', into: 'A', absorbed: 'B' }, w).tier).toBe('critical')
    expect(galaxyDraft({ type: 'formed', name: 'A' }, w).tier).toBe('notable')
    expect(galaxyDraft({ type: 'dispersed', name: 'A' }, w).tier).toBe('routine')
    expect(galaxyDraft({ type: 'absorbed', into: 'A', absorbed: 'B' }, w).tier).toBe('routine')
  })
})

describe('subject mapping', () => {
  test('starDied points at the remnant, or nothing when there is none', () => {
    const w = world()
    expect(recordDraft(rec('starDied', { subjectId: 10, otherId: 13, extra: { end: 'whiteDwarf' } }), w).subject).toEqual({ kind: 'star', id: 13 })
    expect(recordDraft(rec('starDied', { subjectId: 10, otherId: -1, extra: { end: 'whiteDwarf' } }), w).subject.kind).toBe('none')
  })

  test('starCollision points at the remnant', () => {
    const w = world()
    const d = recordDraft(rec('starCollision', { subjectId: 10, otherId: 13, extra: { remnantId: 14, remnantKind: Kind.Star } }), w)
    expect(d.subject).toEqual({ kind: 'star', id: 14 })
  })

  test('blackHoleCapture points at the hole', () => {
    const d = recordDraft(rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), world())
    expect(d.subject).toEqual({ kind: 'star', id: 12 })
  })

  test('planetStripped prefers the rogue, otherwise the host system', () => {
    const w = world()
    expect(recordDraft(rec('planetStripped', { subjectId: 10, otherId: 11, value: 0 }), w).subject).toEqual({ kind: 'rogue', id: 11, sysId: 10, planetIndex: 0 })
    expect(recordDraft(rec('planetStripped', { subjectId: 10, otherId: 99, value: 0 }), w).subject).toEqual({ kind: 'system', id: 10, sysId: 10, planetIndex: 0 })
  })

  test('planetStripped wording: a spawned rogue wins over any cause', () => {
    const w = world()
    for (const cause of ['pass', 'supernova', 'merger', 'swallowed']) {
      const d = recordDraft(rec('planetStripped', { subjectId: 10, otherId: 11, value: 0, extra: { cause } }), w)
      expect(d.text).toBe('LB-10 b becomes a rogue planet')
    }
  })

  test('planetStripped wording without a rogue follows the cause', () => {
    const w = world()
    const text = (cause: string) => recordDraft(rec('planetStripped', { subjectId: 10, otherId: -1, value: 0, extra: { cause } }), w).text
    expect(text('pass')).toBe('LB-10 b is lost')
    expect(text('merger')).toBe('LB-10 b is lost')
    expect(text('supernova')).toBe('LB-10 b is lost when its star explodes')
    expect(text('swallowed')).toBe('LB-10 b falls into a black hole with its star')
    expect(text('engulfed')).toBe('LB-10 b is swallowed by its star')
    expect(recordDraft(rec('planetStripped', { subjectId: 10, otherId: -1, value: 0 }), w).text).toBe('LB-10 b is lost')
  })

  test('rogueAbsorbed points at the rogue; capGrew has no subject', () => {
    const w = world()
    expect(recordDraft(rec('rogueAbsorbed', { subjectId: 11, otherId: 10 }), w).subject).toEqual({ kind: 'rogue', id: 11 })
    expect(recordDraft(rec('capGrew', { value: 420 }), w).subject.kind).toBe('none')
  })

  test('galaxy events resolve their galaxy by name', () => {
    const w = world()
    expect(galaxyDraft({ type: 'formed', name: 'Andromeda' }, w).subject).toEqual({ kind: 'galaxy', id: 7, uid: 7 })
    expect(galaxyDraft({ type: 'formed', name: 'Nowhere' }, w).subject.kind).toBe('none')
  })
})

describe('feed log', () => {
  test('routine bursts within the window merge into one counted entry', () => {
    const log = new FeedLog()
    for (let i = 0; i < 12; i++) {
      log.push(draft({ text: 'A star ignites', time: 100 + i * 0.5, burst: 'starBorn', subject: { kind: 'star', id: i } }))
    }
    const entries = log.visible('all')
    expect(entries).toHaveLength(1)
    expect(entries[0].count).toBe(12)
    expect(entries[0].text).toBe('12 stars ignite')
  })

  test('bursts outside the window start a new entry', () => {
    const log = new FeedLog()
    log.push(draft({ burst: 'starBorn', time: 0 }))
    log.push(draft({ burst: 'starBorn', time: BURST_WINDOW + 1 }))
    expect(log.visible('all')).toHaveLength(2)
  })

  test('the cap evicts routine entries first, then notable, keeping critical', () => {
    const log = new FeedLog(5)
    log.push(draft({ tier: 'critical', text: 'c1', time: 1 }))
    log.push(draft({ tier: 'notable', text: 'n1', time: 2 }))
    log.push(draft({ tier: 'routine', text: 'r1', time: 3 }))
    log.push(draft({ tier: 'routine', text: 'r2', time: 4 }))
    log.push(draft({ tier: 'routine', text: 'r3', time: 5 }))
    log.push(draft({ tier: 'routine', text: 'r4', time: 6 }))
    expect(log.entries.map((e) => e.text)).toEqual(['c1', 'n1', 'r2', 'r3', 'r4'])
    log.push(draft({ tier: 'critical', text: 'c2', time: 7 }))
    expect(log.entries.map((e) => e.text)).toEqual(['c1', 'n1', 'r3', 'r4', 'c2'])
    log.push(draft({ tier: 'critical', text: 'c3', time: 8 }))
    expect(log.entries.map((e) => e.text)).toEqual(['c1', 'n1', 'r4', 'c2', 'c3'])
    log.push(draft({ tier: 'critical', text: 'c4', time: 9 }))
    expect(log.entries.map((e) => e.text)).toEqual(['c1', 'n1', 'c2', 'c3', 'c4'])
    log.push(draft({ tier: 'critical', text: 'c5', time: 10 }))
    expect(log.entries.map((e) => e.text)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
  })

  test('default capacity is 400', () => {
    const log = new FeedLog()
    for (let i = 0; i < FEED_CAPACITY + 10; i++) {
      log.push(draft({ tier: 'routine', text: `r${i}`, time: i * 100 }))
    }
    expect(log.entries.length).toBe(FEED_CAPACITY)
  })

  test('eviction drops routine rows before notable and critical ones', () => {
    const log = new FeedLog()
    for (let i = 0; i < FEED_CAPACITY; i++) {
      log.push(draft({ tier: 'routine', text: `r${i}`, time: i }))
    }
    for (const text of ['galaxy A', 'galaxy B', 'galaxy C']) {
      log.push(draft({ tier: 'notable', text, time: 1000 }))
    }
    log.push(draft({ tier: 'critical', text: 'merger', time: 1001 }))
    for (let i = 0; i < 100; i++) {
      log.push(draft({ tier: 'routine', text: `late ${i}`, time: 2000 + i }))
    }
    expect(log.entries.length).toBe(FEED_CAPACITY)
    expect(log.entries.filter((e) => e.tier !== 'routine').map((e) => e.text)).toEqual(['galaxy A', 'galaxy B', 'galaxy C', 'merger'])
  })

  test('a burst of broken pairs collapses into one routine line', () => {
    const log = new FeedLog()
    const w = world()
    for (let i = 0; i < 70; i++) {
      log.push(recordDraft(rec('pairBroken', { subjectId: 10, time: 100 + i * 0.1 }), w))
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].text).toBe('70 binary pairs come apart')
    expect(log.entries[0].tier).toBe('routine')
    expect(log.visible('notable')).toEqual([])
  })

  test('filter chips show the right tiers, newest first', () => {
    const log = new FeedLog()
    log.push(draft({ tier: 'routine', text: 'r', time: 1 }))
    log.push(draft({ tier: 'notable', text: 'n', time: 2 }))
    log.push(draft({ tier: 'critical', text: 'c', time: 3 }))
    const expected: Record<FeedFilter, string[]> = { critical: ['c'], notable: ['c', 'n'], all: ['c', 'n', 'r'] }
    for (const filter of ['critical', 'notable', 'all'] as const) {
      expect(log.visible(filter).map((e) => e.text)).toEqual(expected[filter])
    }
    expect(passesFilter('notable', 'routine')).toBe(false)
    expect(passesFilter('critical', 'notable')).toBe(false)
    expect(passesFilter('all', 'routine')).toBe(true)
  })

  test('unread counts notable and critical entries, not routine ones, until the panel is opened', () => {
    const log = new FeedLog()
    log.push(draft({ tier: 'critical', text: 'c1', time: 1 }))
    log.push(draft({ tier: 'notable', text: 'n', time: 2 }))
    log.push(draft({ tier: 'critical', text: 'c2', time: 3 }))
    expect(log.unread).toBe(3)
    log.setOpen(true)
    expect(log.unread).toBe(0)
    log.push(draft({ tier: 'critical', text: 'c3', time: 4 }))
    expect(log.unread).toBe(0)
    log.setOpen(false)
    log.push(draft({ tier: 'critical', text: 'c4', time: 5 }))
    expect(log.unread).toBe(1)
  })
})

describe('toast and sim dedupe', () => {
  test('toasts that have a sim or galaxy equivalent are not copied into the feed', () => {
    expect(toastDraft(say('supernova'), 0)).toBeNull()
    expect(toastDraft(say('pulsar'), 0)).toBeNull()
    expect(toastDraft(say('starCollision'), 0)).toBeNull()
    expect(toastDraft(say('galaxyForms', 'Andromeda'), 0)).toBeNull()
    expect(toastDraft(say('galaxyMerging', 'Andromeda', 'Milky'), 0)).toBeNull()
  })

  test('other toasts reach the feed with their tier', () => {
    expect(toastDraft(say('bang'), 0)?.tier).toBe('notable')
    expect(toastDraft(say('redGiant'), 0)?.tier).toBe('routine')
    expect(toastDraft(say('overlayRings'), 0)?.source).toBe('toast')
  })
})

describe('stale subjects', () => {
  test('a missing subject resolves as gone and keeps its last position', () => {
    const w = world()
    const log = new FeedLog()
    const entry = log.push(draft({ tier: 'notable', subject: { kind: 'rogue', id: 11 }, x: 3, y: 4, time: 1 }))
    expect(refreshEntry(entry, w).present).toBe(true)
    expect(entry.lastX).toBe(5)
    expect(entry.lastY).toBe(6)
    w.bodies.delete(11)
    const resolved = resolveSubject(entry.subject, w)
    expect(resolved.present).toBe(false)
    refreshEntry(entry, w)
    expect(entry.gone).toBe(true)
    expect(entry.lastX).toBe(5)
    expect(entry.lastY).toBe(6)
  })

  test('a subject id that was never seen does not throw', () => {
    const w = world()
    expect(resolveSubject({ kind: 'star', id: 4242 }, w).present).toBe(false)
    expect(resolveSubject({ kind: 'galaxy', id: 1, uid: 99 }, w).present).toBe(false)
    expect(resolveSubject({ kind: 'planet', id: 4242, sysId: 4242, planetIndex: 0 }, w).present).toBe(false)
  })

  test('planet subjects resolve through the host star sysId column', () => {
    const w = world()
    w.hosts.set(77, 13)
    expect(resolveSubject({ kind: 'planet', id: 77, sysId: 77, planetIndex: 0 }, w)).toEqual({ present: true, starId: 13, x: 9, y: 9 })
  })

  test('findHostStar matches the sysId column first, then id', () => {
    const cols = {
      count: 3,
      kind: new Uint8Array([Kind.Star, Kind.Star, Kind.Planet]),
      id: new Uint32Array([5, 6, 7]),
      sysId: new Int32Array([40, 41, 42]),
    }
    expect(findHostStar(cols, 41)).toBe(6)
    expect(findHostStar(cols, 6)).toBe(6)
    expect(findHostStar(cols, 7)).toBeUndefined()
    expect(findHostStar(cols, 999)).toBeUndefined()
  })

  test('a white dwarf host still answers for its system; a neutron star or black hole cannot host one', () => {
    const cols = {
      count: 3,
      kind: new Uint8Array([Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]),
      id: new Uint32Array([21, 22, 23]),
      sysId: new Int32Array([60, 61, 62]),
    }
    expect(findHostStar(cols, 60)).toBe(21)
    expect(findHostStar(cols, 21)).toBe(21)
    expect(findHostStar(cols, 61)).toBeUndefined()
    expect(findHostStar(cols, 62)).toBeUndefined()
    const w = world()
    w.bodies.set(21, { x: 2, y: 3, kind: Kind.WhiteDwarf, sysId: 60 })
    w.hosts.set(60, 21)
    expect(resolveSubject({ kind: 'system', id: 60, sysId: 60 }, w)).toEqual({ present: true, starId: 21, x: 2, y: 3 })
  })
})

describe('habitable world watch', () => {
  test('the first observation is a baseline, then new stars announce once per cooldown', () => {
    const watch = new WorldWatch()
    expect(watch.observe([{ id: 1, bestIndex: 0 }], 0)).toEqual([])
    expect(watch.observe([{ id: 1, bestIndex: 0 }, { id: 2, bestIndex: 1 }], WORLD_CHECK_MS)).toEqual([{ id: 2, bestIndex: 1 }])
    expect(watch.observe([{ id: 1, bestIndex: 0 }], WORLD_CHECK_MS * 2)).toEqual([])
    expect(watch.observe([{ id: 1, bestIndex: 0 }, { id: 2, bestIndex: 1 }], WORLD_CHECK_MS * 3)).toEqual([])
    expect(watch.observe([{ id: 1, bestIndex: 0 }], WORLD_CHECK_MS * 4)).toEqual([])
    expect(watch.observe([{ id: 1, bestIndex: 0 }, { id: 2, bestIndex: 1 }], WORLD_CHECK_MS * 4 + WORLD_COOLDOWN_MS)).toEqual([{ id: 2, bestIndex: 1 }])
  })

  test('the 1 Hz throttle holds between checks', () => {
    const watch = new WorldWatch()
    watch.observe([], 0)
    expect(watch.observe([{ id: 3, bestIndex: 0 }], 500)).toEqual([])
    expect(watch.observe([{ id: 3, bestIndex: 0 }], WORLD_CHECK_MS)).toEqual([{ id: 3, bestIndex: 0 }])
  })
})

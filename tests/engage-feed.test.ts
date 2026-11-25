import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { SimEvent } from '../src/engine/events'
import type { GalaxyEvent } from '../src/galaxies/tracker'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { say } from '../src/ui/messages'
import {
  FeedLog,
  galaxyDraft,
  noSubject,
  passesFilter,
  recordDraft,
  tierOfRecord,
  worldDraft,
  type BodyPoint,
  type FeedDraft,
  type FeedWorld,
} from '../src/ui/feedPolicy'
import { GalaxyToasts, MERGE_HOLE_RATE_MS, TOAST_RATE_MS, ToastPolicy } from '../src/ui/toastPolicy'

interface FakeWorld extends FeedWorld {
  bodies: Map<number, BodyPoint>
  habitableSystems: Set<number>
  galaxyNames: Map<number, string>
  clock: number
}

function world(): FakeWorld {
  const w: FakeWorld = {
    bodies: new Map(),
    habitableSystems: new Set(),
    galaxyNames: new Map(),
    clock: 0,
    now: () => w.clock,
    bodyAt: (id) => w.bodies.get(id),
    hostStarOf: (sysId) => sysId,
    systemHabitable: (sysId) => w.habitableSystems.has(sysId),
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: (id) => `LB-${id}`,
    planetName: (id, index) => `LB-${id} ${'bcdef'[index] ?? 'z'}`,
    haloName: () => undefined,
    galaxyNameOfBody: (id) => w.galaxyNames.get(id),
  }
  w.bodies.set(11, { x: 5, y: 6, kind: Kind.Planet, sysId: 11 })
  w.bodies.set(12, { x: 7, y: 8, kind: Kind.BlackHole, sysId: 12 })
  return w
}

function rec(type: FeedType, over: Partial<FeedRecord> = {}): FeedRecord {
  return { type, time: 100, subjectId: 1, otherId: -1, x: 3, y: 4, value: 0, ...over }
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

function collision(remnantKind: number): SimEvent {
  return {
    type: 'starCollision',
    time: 0,
    x: 0,
    y: 0,
    mass: 30,
    aId: 1,
    bId: 2,
    remnantId: 3,
    ejecta: 4,
    remnantKind,
    youngAge: 0,
    oldAge: 0,
    speedRatio: 0,
    holeDistance: Infinity,
  } as SimEvent
}

function plainDraft(time: number): FeedDraft {
  return { tier: 'routine', text: 'filler', time, subject: noSubject(), source: 'sim' }
}

describe('E1 collision toasts', () => {
  test('a routine star collision toasts once, then never again', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(collision(Kind.Star), 0)).toEqual([say('starCollision')])
    expect(policy.onEvent(collision(Kind.Star), TOAST_RATE_MS + 1)).toEqual([])
    expect(policy.onEvent(collision(Kind.Star), 10 * 60 * 1000)).toEqual([])
  })

  test('a collision that leaves a black hole toasts the merge on its own 60 s rate', () => {
    const policy = new ToastPolicy()
    expect(policy.onEvent(collision(Kind.BlackHole), 0)).toEqual([say('starCollision'), say('mergeBlackHole')])
    expect(policy.onEvent(collision(Kind.BlackHole), TOAST_RATE_MS + 1)).toEqual([])
    expect(policy.onEvent(collision(Kind.BlackHole), MERGE_HOLE_RATE_MS - 1)).toEqual([])
    expect(policy.onEvent(collision(Kind.BlackHole), MERGE_HOLE_RATE_MS)).toEqual([say('mergeBlackHole')])
  })

  test('a repeated collision text collapses into one row with a count', () => {
    const log = new FeedLog()
    const w = world()
    log.push(recordDraft(rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star } }), w))
    log.push(recordDraft(rec('starCollision', { time: 200, extra: { remnantId: 4, remnantKind: Kind.Star } }), w))
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].count).toBe(2)
  })

  test('nameless rows from different bodies fold into one counted row, and the row follows the latest body', () => {
    const log = new FeedLog()
    const w = world()
    for (let k = 0; k < 17; k++) {
      log.push(recordDraft(rec('rogueAbsorbed', { subjectId: 100 + k, otherId: 12, time: 100 + k }), w))
    }
    for (let k = 0; k < 14; k++) {
      log.push(recordDraft(rec('typeIa', { subjectId: 200 + k, time: 150 + k }), w))
    }
    expect(log.entries.map((e) => [e.text, e.count])).toEqual([
      ['A rogue planet is swallowed by a black hole', 17],
      ['A white dwarf explodes as a supernova', 14],
    ])
    expect(log.entries[0].subject).toMatchObject({ kind: 'rogue', id: 116 })
    expect(log.entries[1].tier).toBe('routine')
  })
})

describe('E7 tiers', () => {
  test('critical is reserved for central merges and habitable-system planet losses', () => {
    const w = world()
    w.habitableSystems.add(50)
    expect(tierOfRecord(rec('holesMerged', { extra: { central: true } }), w)).toBe('critical')
    expect(tierOfRecord(rec('planetStripped', { subjectId: 50, otherId: -1, value: 0 }), w)).toBe('critical')
    expect(tierOfRecord(rec('starBorn'), w)).toBe('routine')
  })

  test('supernovae, black hole collapses, tidal disruptions and formed galaxies are notable; a white dwarf supernova is routine', () => {
    const w = world()
    expect(tierOfRecord(rec('starDied', { extra: { end: 'neutronStar', supernova: true } }), w)).toBe('notable')
    expect(tierOfRecord(rec('starDied', { extra: { end: 'blackHole', supernova: false } }), w)).toBe('notable')
    expect(tierOfRecord(rec('typeIa'), w)).toBe('routine')
    expect(tierOfRecord(rec('blackHoleCapture', { subjectId: 12, otherId: 10, extra: { tidal: true } }), w)).toBe('notable')
    expect(galaxyDraft({ type: 'formed', name: 'A' }, w).tier).toBe('notable')
  })

  test('ordinary deaths, collisions, plain losses and plain swallows are routine', () => {
    const w = world()
    expect(tierOfRecord(rec('starDied', { extra: { end: 'whiteDwarf', supernova: false } }), w)).toBe('routine')
    expect(tierOfRecord(rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star } }), w)).toBe('routine')
    expect(tierOfRecord(rec('planetStripped', { subjectId: 51, otherId: -1, value: 0 }), w)).toBe('routine')
    expect(tierOfRecord(rec('blackHoleCapture', { subjectId: 12, otherId: 10 }), w)).toBe('routine')
    expect(tierOfRecord(rec('rogueAbsorbed', { subjectId: 11, otherId: 12 }), w)).toBe('routine')
  })

  test('the default Notable+ filter keeps a supernova and drops an ordinary death', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(rec('starDied', { extra: { end: 'whiteDwarf', supernova: false } }), w))
    log.push(recordDraft(rec('starDied', { time: 300, extra: { end: 'neutronStar', supernova: true } }), w))
    expect(log.visible('notable').map((e) => e.tier)).toEqual(['notable'])
    expect(log.visible('all').length).toBe(2)
    expect(passesFilter('critical', 'notable')).toBe(false)
  })

  test('the first habitable world is critical, later finds notable', () => {
    const log = new FeedLog()
    log.push(worldDraft('LB-1 b', 1, 1, 0, 0, 0))
    expect(log.entries[0].tier).toBe('critical')
    log.push(worldDraft('LB-2 c', 2, 2, 0, 0, 100))
    expect(log.entries[1].tier).toBe('notable')
    expect(log.unread).toBe(2)
  })

  test('habitable finds inside the burst window merge; the first world keeps its own row', () => {
    const log = new FeedLog()
    log.push(worldDraft('LB-1 b', 1, 1, 0, 0, 0))
    log.push(worldDraft('LB-2 c', 2, 2, 0, 0, 2))
    log.push(worldDraft('LB-3 d', 3, 3, 0, 0, 4))
    expect(log.entries.map((e) => e.text)).toEqual(['A habitable world is found · LB-1 b', '2 habitable worlds found'])
    expect(log.entries[1].count).toBe(2)
  })
})

describe('E17 wording', () => {
  test('a habitable world is found, not appears', () => {
    expect(say('habitableWorld', 'LB-7 c').text).toBe('A habitable world is found · LB-7 c')
    expect(worldDraft('LB-7 c', 7, 2, 0, 0, 0).text).toBe('A habitable world is found · LB-7 c')
  })
})

describe('E27 dispersal', () => {
  test('a galaxy dispersal raises no toast, but still reaches the log', () => {
    const dispersed: GalaxyEvent = { type: 'dispersed', name: 'Quenutar' }
    expect(new GalaxyToasts(memoryStore()).observe([dispersed], 0)).toEqual([])
    const draft = galaxyDraft(dispersed, world())
    expect(draft.tier).toBe('routine')
    expect(draft.text).toBe(say('galaxyDispersed', 'Quenutar').text)
  })
})

describe('E10 deaths name who and where', () => {
  test('a death row starts with the designation and ends with the mass in SUN', () => {
    const w = world()
    const draft = recordDraft(rec('starDied', { subjectId: 40, otherId: 41, value: 25.2, extra: { end: 'whiteDwarf', supernova: false } }), w)
    expect(draft.text).toBe('LB-40 fades into a white dwarf · from a star of 3.0 SUN')
    expect(draft.subject).toEqual({ kind: 'star', id: 41 })
  })

  test('a tidal disruption names the galaxy of the black hole when it is known', () => {
    const w = world()
    w.galaxyNames.set(12, 'Quenutar')
    const tidal = rec('blackHoleCapture', { subjectId: 12, otherId: 10, extra: { tidal: true } })
    expect(recordDraft(tidal, w).text).toBe('A black hole tears a star apart in Quenutar')
    w.galaxyNames.clear()
    expect(recordDraft(tidal, w).text).toBe('A black hole tears a star apart')
  })
})

describe('E11 firsts stay in the log', () => {
  test('the first star ignition is pinned and survives 2,000 routine pushes', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(rec('starBorn', { subjectId: 30, time: 0 }), w))
    for (let i = 0; i < 2000; i++) {
      log.push(plainDraft(i * 20))
    }
    const first = log.entries.find((e) => e.pinned === true)
    expect(first?.text).toBe('A star ignites')
    expect(log.visible('critical').some((e) => e.pinned === true)).toBe(true)
  })

  test('a pinned row is never merged into a later burst', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(rec('starBorn', { subjectId: 30, time: 0 }), w))
    log.push(recordDraft(rec('starBorn', { subjectId: 31, time: 1 }), w))
    log.push(recordDraft(rec('starBorn', { subjectId: 32, time: 2 }), w))
    expect(log.entries.map((e) => e.text)).toEqual(['A star ignites', '2 stars ignite'])
    expect(log.entries[0].pinned).toBe(true)
  })

  test('a second supernova is not pinned', () => {
    const w = world()
    const log = new FeedLog()
    const supernova = rec('starDied', { extra: { end: 'neutronStar', supernova: true } })
    log.push(recordDraft(supernova, w))
    log.push(recordDraft({ ...supernova, time: 500 }, w))
    expect(log.entries.map((e) => e.pinned === true)).toEqual([true, false])
  })
})

describe('E8 one line per dying system', () => {
  test('planet losses in one galaxy roll up into one row per window', () => {
    const w = world()
    const log = new FeedLog()
    for (let i = 0; i < 6; i++) {
      log.push(recordDraft(rec('planetStripped', { subjectId: 50, value: i, extra: { cause: 'supernova' } }), w))
    }
    for (let i = 0; i < 2; i++) {
      log.push(recordDraft(rec('planetStripped', { subjectId: 51, value: i, extra: { cause: 'supernova' } }), w))
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries.map((e) => e.text)).toEqual(['8 worlds lost at once · its star explodes'])
  })

  test('mixed causes say only how many planets were lost', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(rec('planetStripped', { subjectId: 50, value: 0, extra: { cause: 'engulfed' } }), w))
    log.push(recordDraft(rec('planetStripped', { subjectId: 50, value: 1, extra: { cause: 'supernova' } }), w))
    expect(log.entries.map((e) => e.text)).toEqual(['2 worlds lost at once'])
  })

  test('a galaxy that loses three planets stays routine, and a habitable world keeps its own critical row', () => {
    const w = world()
    const log = new FeedLog()
    for (let i = 0; i < 3; i++) {
      log.push(recordDraft(rec('planetStripped', { subjectId: 50, value: i, extra: { cause: 'engulfed' } }), w))
    }
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].tier).toBe('routine')
    w.habitableSystems.add(60)
    log.push(recordDraft(rec('planetStripped', { subjectId: 60, value: 0 }), w))
    log.push(recordDraft(rec('planetStripped', { subjectId: 60, value: 1 }), w))
    expect(log.entries[1].tier).toBe('critical')
  })

  test('planets thrown out as rogues roll up with the other losses', () => {
    const w = world()
    const log = new FeedLog()
    log.push(recordDraft(rec('planetStripped', { subjectId: 50, otherId: 11, value: 0 }), w))
    log.push(recordDraft(rec('planetStripped', { subjectId: 50, otherId: 11, value: 1 }), w))
    expect(log.entries.length).toBe(1)
    expect(log.entries[0].count).toBe(2)
    expect(log.entries[0].subject.kind).toBe('rogue')
  })
})

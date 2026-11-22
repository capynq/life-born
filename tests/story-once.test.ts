import { describe, expect, test } from 'bun:test'
import { RecordIntake } from '../src/app/recordIntake'
import { remnantLinks } from '../src/app/bookmarkFollow'
import { SavedBook } from '../src/app/savedBodies'
import { FeedLog } from '../src/ui/feedLog'
import { toastDraft } from '../src/ui/feedDraft'
import { retextEntry } from '../src/ui/feedText'
import { entrySaved, storyKeep, storyKindOf, storyNewest } from '../src/ui/storyRules'
import { pushRecords } from '../src/ui/recordPush'
import { say, type Message } from '../src/ui/messages'
import { FIRST_GAP_MS, observedToasts } from '../src/ui/toastPolicy'
import { GalaxyFirstToasts, GalaxyToasts } from '../src/ui/galaxyToasts'
import { Kind } from '../src/sim/bodies'
import type { FeedEntry, FeedWorld } from '../src/ui/feedTypes'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import type { KeyValueStorage } from '../src/ui/onboarding'

function world(over: Partial<FeedWorld> = {}): FeedWorld {
  return {
    now: () => 500,
    bodyAt: (id) => ({ x: 0, y: 0, kind: Kind.Star, sysId: id, mass: 1 }),
    hostStarOf: (sysId) => sysId,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: (id) => `S${id}`,
    planetName: (_id, index) => `P${index}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => 'Velor',
    ...over,
  }
}

function rec(type: FeedType, over: Partial<FeedRecord> = {}): FeedRecord {
  return { type, time: 10, subjectId: 1, otherId: -1, x: 3, y: 4, value: 0, ...over }
}

function memoryStore(): KeyValueStorage {
  const data = new Map<string, string>()
  return { get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v) }
}

interface Rig {
  log: FeedLog
  book: SavedBook
  toasts: Message[]
  intake: RecordIntake
}

function rig(book = new SavedBook(() => []), w: FeedWorld = world()): Rig {
  const log = new FeedLog()
  const toasts: Message[] = []
  let at = 0
  const intake = new RecordIntake({
    feed: { pushRecords: (batch, saved) => pushRecords(log, w, batch, saved) },
    world: w,
    toasts: { push: (messages) => void toasts.push(...messages) },
    isBookmarked: (id) => book.bookmarked(id),
    isPlanetSaved: (sysId, planet) => book.planetSaved(sysId, planet),
    followBookmarks: (batch) => void book.follow(remnantLinks(batch)),
    flushStories: () => undefined,
    now: () => (at += 100000),
  })
  return { log, book, toasts, intake }
}

const savedPredicate = (book: SavedBook) => (entry: FeedEntry): boolean => entrySaved(entry, (s) => book.isSavedSubject(s), (s) => book.isSavedBody(s))

describe('L08-2: a bookmark follows its star into the remnant', () => {
  test('the star ref moves to the remnant and keeps its old rows saved', () => {
    const r = rig()
    r.book.toggle({ kind: 'star', id: 5 })
    r.intake.intake([rec('starBorn', { subjectId: 5 })])
    r.intake.intake([rec('starDied', { subjectId: 5, otherId: 77, extra: { end: 'whiteDwarf', supernova: false }, value: 100 })])
    expect(r.book.rows).toEqual([{ kind: 'star', id: 77, was: [5] }])
    expect(r.book.bookmarked(77)).toBe(true)
    const saved = savedPredicate(r.book)
    const rows = r.log.entries.filter((e) => storyKeep(e, saved))
    expect(rows.map((e) => e.subject.id)).toEqual([5, 77])
    expect(r.toasts.some((m) => m.key === 'savedEvent')).toBe(true)
  })

  test('the remapped ref survives export and import, and a star merged into a heavier remnant follows too', () => {
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'star', id: 5 })
    book.follow(remnantLinks([rec('starCollision', { subjectId: 9, otherId: 5, extra: { remnantId: 9 } })]))
    const copy = new SavedBook(() => [])
    copy.importState(book.exportState())
    expect(copy.rows).toEqual([{ kind: 'star', id: 9, was: [5] }])
    expect(copy.isSavedSubject({ kind: 'star', id: 5 })).toBe(true)
    expect(copy.toggle({ kind: 'star', id: 9 })).toBe(false)
    expect(copy.rows).toEqual([])
  })

  test('the names remap carries a dead id to its heir', () => {
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'star', id: 5 })
    expect(book.follow([], (id) => (id === 5 ? 6 : null))).toBe(true)
    expect(book.bookmarked(6)).toBe(true)
  })
})

describe('L08-4, L08-6, L08-19: a toast is never logged a second time, and a logged one keeps its own time', () => {
  test('saved-event and late-era toasts leave no second row', () => {
    for (const key of ['savedEvent', 'eraPeak', 'eraWaning', 'eraDim', 'halfDead'] as const) {
      const message = key === 'savedEvent' ? say(key, 'x') : say(key)
      expect(toastDraft(message, 900)).toBeNull()
    }
  })

  test('a logged toast takes the event time of its place, not the frame time', () => {
    const message: Message = { ...say('redGiant'), where: { subject: { kind: 'star', id: 4 }, x: 1, y: 2, time: 321 } }
    expect(toastDraft(message, 900)?.time).toBe(321)
  })
})

describe('L08-7, L08-13: one trigger per first', () => {
  test('the first galaxy merger toasts once, from the chronicle', () => {
    const store = memoryStore()
    expect(new GalaxyToasts(store).observe([{ type: 'merged', into: 'Velor', absorbed: 'Ashka' }], 0)).toEqual([])
    const merge = { kind: 'merge' as const, time: 1, uid: 1, name: 'Velor', absorbed: 'Ashka', absorbedUid: undefined }
    expect(new GalaxyFirstToasts(store).observe([merge], 0).map((m) => m.key)).toEqual(['firstMerger'])
  })

  test('the first quasar is the pinned wind record and toasts from it, once, with its galaxy', () => {
    const r = rig()
    r.intake.intake([rec('quasarWind', { subjectId: 40 })])
    expect(r.toasts.filter((m) => m.key === 'firstQuasar').map((m) => m.text)).toEqual(['First quasar · Velor'])
    expect(r.log.entries[0].pin).toBe('firstQuasar')
    r.intake.intake([rec('quasarWind', { subjectId: 41, time: 99 })])
    expect(r.toasts.filter((m) => m.key === 'firstQuasar')).toHaveLength(1)
    const core = { kind: 'core' as const, time: 4, uid: 4, name: 'Fenosa', awake: true }
    expect(new GalaxyFirstToasts(memoryStore()).observe([core], 0)).toEqual([])
  })
})

describe('L08-8: firsts shown as toasts reach the Story and the Timeline', () => {
  test('first nova, first star torn apart and first red giant are pinned and kept by the Story', () => {
    const log = new FeedLog()
    const w = world({ bodyAt: () => ({ x: 0, y: 0, kind: Kind.BlackHole, sysId: 1, mass: 1e6 }) })
    pushRecords(log, w, [rec('nova', { subjectId: 7, extra: { sysId: 7, core: 1 } }), rec('blackHoleCapture', { subjectId: 3, otherId: 8, extra: { tidal: true, angle: 0 } })], () => false)
    const giant = toastDraft({ ...say('redGiant'), where: { subject: { kind: 'star', id: 4 }, x: 1, y: 2, time: 30 } }, 0)
    expect(giant).not.toBeNull()
    if (giant !== null) {
      log.push(giant)
    }
    const pins = log.entries.filter((e) => e.pinned === true).map((e) => e.pin)
    expect(pins).toEqual(['firstNova', 'firstTidal', 'firstGiant'])
    expect(log.entries.every((e) => storyKeep(e, () => false))).toBe(true)
  })
})

describe('L08-18: repeat merging needs the same subject', () => {
  test('two unrelated plain events with one text stay two rows, the same body merges', () => {
    const log = new FeedLog()
    const w = world()
    const swallow = (hole: number, time: number): FeedRecord => rec('blackHoleCapture', { subjectId: hole, otherId: 90, time, extra: { tidal: false, angle: 0 } })
    pushRecords(log, w, [swallow(10, 100), swallow(20, 101)], () => false)
    expect(log.entries).toHaveLength(2)
    pushRecords(log, w, [swallow(10, 102)], () => false)
    expect(log.entries).toHaveLength(2)
    expect(log.entries.find((e) => e.subject.id === 10)?.count).toBe(2)
  })
})

describe('L13-2: a saved world that goes rogue or is lost is a saved event', () => {
  const stripped = (over: Partial<FeedRecord> = {}): FeedRecord => rec('planetStripped', { subjectId: 7, otherId: 42, value: 2, extra: { cause: 'ejected' }, ...over })

  test('a bookmarked planet going rogue toasts and keeps a Story row', () => {
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'planet', id: 7, planet: 2 })
    const r = rig(book)
    r.intake.intake([stripped()])
    expect(r.toasts.map((m) => m.key)).toEqual(['savedEvent'])
    expect(r.toasts[0].where?.subject).toEqual({ kind: 'rogue', id: 42, sysId: 7, planetIndex: 2 })
    const saved = savedPredicate(book)
    expect(r.log.entries.filter((e) => storyKeep(e, saved))).toHaveLength(1)
    expect(storyKindOf(r.log.entries[0], saved)).toBe('saved')
  })

  test('a saved world engulfed with its star is not folded into a loss group, and sibling planets each speak', () => {
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'planet', id: 7, planet: 1 })
    book.toggle({ kind: 'planet', id: 7, planet: 2 })
    const r = rig(book)
    r.intake.intake([stripped({ otherId: -1, extra: { cause: 'engulfed' }, value: 1 }), stripped({ otherId: -1, extra: { cause: 'engulfed' }, value: 2 }), stripped({ otherId: -1, extra: { cause: 'engulfed' }, value: 3 })])
    expect(r.toasts).toHaveLength(2)
    const saved = savedPredicate(book)
    expect(r.log.entries.filter((e) => storyKeep(e, saved))).toHaveLength(2)
  })

  test('a planet ref made on a remnant host still matches its system id', () => {
    const book = new SavedBook(() => [], (id) => (id === 77 ? 7 : id))
    book.toggle({ kind: 'planet', id: 77, planet: 2 })
    expect(book.planetSaved(7, 2)).toBe(true)
    expect(book.isSavedSubject({ kind: 'rogue', id: 42, sysId: 7, planetIndex: 2 })).toBe(true)
    expect(book.isSavedSubject({ kind: 'rogue', id: 42, sysId: 7, planetIndex: 1 })).toBe(false)
  })
})

describe('L08-15, L08-16: one badge rule, and a saved first shows the First icon', () => {
  const entry = (over: Partial<FeedEntry>): FeedEntry => ({ tier: 'routine', text: 'x', time: 0, subject: { kind: 'star', id: 9 }, source: 'sim', id: 1, count: 1, gone: false, ...over })

  test('a routine saved row does not light the Story badge, a notable one does', () => {
    const saved = (e: FeedEntry): boolean => e.subject.id === 9
    expect(storyNewest([entry({ id: 4 })], saved)).toBe(0)
    expect(storyNewest([entry({ id: 4 }), entry({ id: 6, tier: 'notable' }), entry({ id: 8, pinned: true })], saved)).toBe(8)
  })

  test('a pinned first keeps the First kind when it is also saved', () => {
    expect(storyKindOf(entry({ pinned: true }), () => true)).toBe('first')
    expect(storyKindOf(entry({}), () => true)).toBe('saved')
  })
})

describe('L11b-3: two firsts in one frame are shown a few seconds apart', () => {
  test('the second first is held for the gap, a saved toast is not', () => {
    const shown: string[] = []
    const timers: { run: () => void; ms: number }[] = []
    let clock = 1000
    const sink = observedToasts(
      { push: (texts) => void shown.push(...texts) },
      () => undefined,
      () => false,
      undefined,
      { clock: () => clock, later: (run, ms) => { timers.push({ run, ms }); return () => undefined } },
    )
    sink.push([say('firstLight')])
    sink.push([say('firstBinary')])
    sink.push([say('savedEvent', 'Medor · supernova')])
    expect(shown).toEqual([say('firstLight').text, 'Medor · supernova'])
    expect(timers).toHaveLength(1)
    expect(timers[0].ms).toBe(FIRST_GAP_MS)
    clock += FIRST_GAP_MS
    timers[0].run()
    expect(shown).toEqual([say('firstLight').text, 'Medor · supernova', say('firstBinary').text])
  })
})

describe('R-1: two central black-hole mergers are two rows, and each learns its galaxy', () => {
  test('the unnamed rows are renamed once the galaxy pass knows the hole', () => {
    const log = new FeedLog()
    let names: Record<number, string> = {}
    const w = world({ galaxyNameOfBody: (id) => names[id] })
    const merge = (hole: number, time: number): FeedRecord => rec('holesMerged', { subjectId: hole, otherId: hole + 1, time, extra: { central: true } })
    pushRecords(log, w, [merge(10, 100), merge(20, 200)], () => false)
    expect(log.entries.map((e) => e.text)).toEqual(['The central black holes merge', 'The central black holes merge'])
    names = { 10: 'Velor', 20: 'Ashka' }
    for (const entry of log.entries) {
      expect(retextEntry(entry, w)).toBe(true)
    }
    expect(log.entries.map((e) => e.text)).toEqual(['The central black holes of Velor merge', 'The central black holes of Ashka merge'])
    expect(retextEntry(log.entries[0], w)).toBe(false)
  })
})

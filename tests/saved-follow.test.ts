import { describe, expect, test } from 'bun:test'
import { RecordIntake } from '../src/app/recordIntake'
import { remnantLinks } from '../src/app/bookmarkFollow'
import { SavedBook } from '../src/app/savedBodies'
import { savedRowsOf, type SavedRowsDeps } from '../src/app/savedRows'
import { NameBook, type BookContext } from '../src/names/book'
import { LOST_AFTER_MS } from '../src/names/bookHelpers'
import { Kind } from '../src/sim/bodies'
import { FeedLog } from '../src/ui/feedLog'
import type { FeedWorld } from '../src/ui/feedTypes'
import type { Message } from '../src/ui/messages'
import { pushRecords } from '../src/ui/recordPush'
import type { FeedRecord, FeedType } from '../src/worker/feed'

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function fr(type: FeedType, time: number, subjectId: number, otherId: number, extra?: Record<string, number | string | boolean>): FeedRecord {
  return { type, time, subjectId, otherId, x: 0, y: 0, value: 0, extra }
}

function born(id: number): FeedRecord {
  return fr('starBorn', id, id, -1)
}

function world(): FeedWorld {
  return {
    now: () => 500,
    bodyAt: (id) => ({ x: 0, y: 0, kind: Kind.BlackHole, sysId: id, mass: 1 }),
    hostStarOf: (sysId) => sysId,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: (id) => `S${id}`,
    planetName: (_id, index) => `P${index}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => undefined,
  }
}

function intakeFor(book: SavedBook, names: NameBook): { intake: (batch: FeedRecord[]) => void; toasts: Message[] } {
  const log = new FeedLog()
  const toasts: Message[] = []
  const w = world()
  const intake = new RecordIntake({
    feed: { pushRecords: (batch, saved) => pushRecords(log, w, batch, saved) },
    world: w,
    toasts: { push: (messages) => void toasts.push(...messages) },
    isBookmarked: (id) => book.bookmarked(id),
    followBookmarks: (batch) => void book.follow(remnantLinks(batch), (id) => names.heirOf(id)),
    flushStories: () => undefined,
    now: () => 0,
  })
  return {
    intake: (batch) => {
      names.apply(batch, NO_CTX)
      intake.intake(batch)
    },
    toasts,
  }
}

function rowDeps(book: SavedBook, names: NameBook): SavedRowsDeps {
  return {
    seed: 1,
    book,
    adopted: () => [],
    latest: () => null,
    lookup: { slotAt: () => { throw new Error('unused') }, hostSpecOf: () => { throw new Error('unused') }, worldStateOf: () => { throw new Error('unused') }, hostLookOf: () => { throw new Error('unused') } },
    bodyTitle: (id) => names.nameOfBody(id) ?? 'unnamed',
    endingOf: (id) => names.endingOf(id),
    focus: () => {},
    jumpToStar: () => {},
    showPlaceOf: () => {},
    selectStar: () => {},
    release: () => {},
    releaseKey: () => {},
  }
}

describe('a saved star that another star absorbs', () => {
  test('keeps its own name and its place, and the merger is announced with both names', () => {
    const names = new NameBook(2)
    const book = new SavedBook(() => [])
    const { intake, toasts } = intakeFor(book, names)
    intake([born(10), born(20)])
    const hanix = names.nameOfBody(10) as string
    const midor = names.nameOfBody(20) as string
    book.toggle({ kind: 'star', id: 10 })
    intake([fr('holesMerged', 5, 20, 10, { central: false })])
    expect(book.rows).toEqual([{ kind: 'star', id: 10 }])
    const [row] = savedRowsOf(rowDeps(book, names))
    expect(row.name).toBe(hanix)
    expect(row.state).toBe(`merged into ${midor}`)
    expect(toasts.map((m) => m.text).join(' ')).toContain(`${midor} absorbs ${hanix}`)
  })

  test('a central merger of a saved hole is named too', () => {
    const names = new NameBook(2)
    const book = new SavedBook(() => [])
    const { intake, toasts } = intakeFor(book, names)
    intake([born(10), born(20)])
    const hanix = names.nameOfBody(10) as string
    book.toggle({ kind: 'star', id: 10 })
    intake([fr('holesMerged', 5, 20, 10, { central: true })])
    expect(toasts.map((m) => m.text).join(' ')).toContain(hanix)
  })

  test('a collision moves only the star that kept its name', () => {
    const names = new NameBook(2)
    const book = new SavedBook(() => [])
    const { intake } = intakeFor(book, names)
    intake([born(10), born(11), born(12), born(13)])
    book.toggle({ kind: 'star', id: 10 })
    book.toggle({ kind: 'star', id: 12 })
    intake([fr('starCollision', 5, 10, 11, { remnantId: 30, remnantKind: Kind.Star, heavyId: 10 })])
    intake([fr('starCollision', 6, 13, 12, { remnantId: 31, remnantKind: Kind.Star, heavyId: 13 })])
    expect(book.rows).toEqual([
      { kind: 'star', id: 30, was: [10] },
      { kind: 'star', id: 12 },
    ])
  })

  test('the links of a collision read the winner the name book recorded', () => {
    const base = fr('starCollision', 5, 1, 2, { remnantId: 9 })
    expect(remnantLinks([base])).toEqual([[1, 9], [2, 9]])
    expect(remnantLinks([{ ...base, names: { winner: 'subject' } }])).toEqual([[1, 9]])
    expect(remnantLinks([{ ...base, names: { winner: 'other' } }])).toEqual([[2, 9]])
  })
})

describe('a saved star that collapses', () => {
  test('keeps one row under its own name and gets a named toast', () => {
    const names = new NameBook(2)
    const book = new SavedBook(() => [])
    const { intake, toasts } = intakeFor(book, names)
    intake([born(10)])
    const hanix = names.nameOfBody(10) as string
    book.toggle({ kind: 'star', id: 10 })
    intake([fr('starDied', 4, 10, 50, { end: 'neutronStar', supernova: true })])
    intake([fr('remnantCollapsed', 8, 80, 50)])
    expect(book.rows).toEqual([{ kind: 'star', id: 80, was: [10, 50] }])
    expect(savedRowsOf(rowDeps(book, names)).map((r) => r.name)).toEqual([hanix])
    expect(toasts.map((m) => m.text).join(' ')).toContain(`${hanix} collapses into a black hole`)
  })
})

describe('a saved white dwarf that explodes with nothing left', () => {
  test('ends as a supernova instead of going out of view, and the ending survives a save', () => {
    const names = new NameBook(2)
    const book = new SavedBook(() => [])
    const { intake, toasts } = intakeFor(book, names)
    intake([born(10)])
    const luthos = names.nameOfBody(10) as string
    book.toggle({ kind: 'star', id: 10 })
    intake([fr('typeIa', 5, 10, -1)])
    expect(toasts.map((m) => m.text).join(' ')).toContain(`${luthos} explodes as a white dwarf supernova`)
    const empty = { count: 0, time: 6, id: [], kind: [], flags: [], holeState: [] }
    names.observeFrame(empty, 0, NO_CTX)
    names.observeFrame(empty, LOST_AFTER_MS + 1, NO_CTX)
    expect(book.rows).toEqual([{ kind: 'star', id: 10 }])
    const copy = new NameBook(2)
    copy.importState(names.exportState())
    const [row] = savedRowsOf(rowDeps(book, copy))
    expect(row.name).toBe(luthos)
    expect(row.state).toBe('exploded as a white dwarf supernova')
  })
})

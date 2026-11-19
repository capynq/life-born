import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { NameBook, type BookContext, type BookInput, type NameFrame, type NameBookState } from '../src/names/book'
import type { FeedRecord, FeedType } from '../src/worker/feed'

type NamedFeedRecord = FeedRecord

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function fr(
  type: FeedType,
  time: number,
  subjectId: number,
  otherId: number,
  extra?: Record<string, number | string | boolean>,
): NamedFeedRecord {
  return { type, time, subjectId, otherId, x: 0, y: 0, value: 0, extra }
}

function born(id: number, time = id): NamedFeedRecord {
  return fr('starBorn', time, id, -1)
}

function collision(a: number, b: number, remnantId: number, remnantKind: number, heavyId: number, time = 10): NamedFeedRecord {
  return fr('starCollision', time, a, b, { remnantId, remnantKind, heavyId })
}

function frameOf(bodies: { id: number; kind: number; flags?: number; hole?: number; pair?: number }[], time = 0): NameFrame {
  return {
    count: bodies.length,
    time,
    id: bodies.map((b) => b.id),
    kind: bodies.map((b) => b.kind),
    flags: bodies.map((b) => b.flags ?? 0),
    holeState: bodies.map((b) => b.hole ?? 0),
    pairStage: bodies.map((b) => b.pair ?? 0),
  }
}

function silenceWarnings<T>(run: () => T): T {
  const warn = console.warn
  console.warn = () => {}
  try {
    return run()
  } finally {
    console.warn = warn
  }
}

function autosOf(book: NameBook, ids: number[]): string[] {
  return ids.map((id) => book.recordOfBody(id)?.auto ?? '')
}

function bornRange(from: number, to: number): BookInput[] {
  const events: BookInput[] = []
  for (let id = from; id <= to; id++) {
    events.push(born(id))
  }
  return events
}

describe('name book, allocation', () => {
  test('10,000 births give 10,000 distinct names', () => {
    const book = new NameBook(1)
    book.apply(bornRange(1, 10000), NO_CTX)
    const names = new Set(autosOf(book, Array.from({ length: 10000 }, (_, i) => i + 1)))
    expect(names.size).toBe(10000)
  })

  test('the same event list gives the same names twice', () => {
    const events: BookInput[] = [...bornRange(1, 200), collision(3, 4, 300, Kind.Star, 4), fr('starDied', 20, 5, 6, { end: 'whiteDwarf', supernova: false }), ...bornRange(201, 260)]
    const first = new NameBook(9)
    const second = new NameBook(9)
    first.apply(events, NO_CTX)
    second.apply(events, NO_CTX)
    const ids = Array.from({ length: 260 }, (_, i) => i + 1)
    expect(ids.map((id) => first.nameOfBody(id))).toEqual(ids.map((id) => second.nameOfBody(id)))
  })

  test('a retired name is never allocated again', () => {
    const book = new NameBook(4)
    const events: BookInput[] = bornRange(1, 60)
    for (let id = 1; id <= 60; id += 2) {
      events.push(collision(id, id + 1, -1, -1, id, 30))
    }
    events.push(...bornRange(100, 2100))
    book.apply(events, NO_CTX)
    const retired = new Set(book.exportState().retired.map((name) => name.toLowerCase()))
    expect(retired.size).toBeGreaterThan(0)
    for (let id = 100; id <= 2100; id++) {
      expect(retired.has((book.recordOfBody(id)?.auto ?? '').toLowerCase())).toBe(false)
    }
  })

  test('a lookup for an unknown or long-dead id returns undefined and allocates nothing', () => {
    const book = new NameBook(5)
    book.apply([born(1), born(2), collision(1, 2, -1, -1, 1)], NO_CTX)
    const churn: BookInput[] = []
    for (let i = 0; i < 600; i++) {
      churn.push(born(10 + 2 * i), born(11 + 2 * i), collision(10 + 2 * i, 11 + 2 * i, -1, -1, 10 + 2 * i))
    }
    book.apply(churn, NO_CTX)
    const before = book.exportState()
    expect(book.nameOfBody(1)).toBeUndefined()
    expect(book.recordOfBody(999999)).toBeUndefined()
    expect(book.nameOfBody(999999)).toBeUndefined()
    const after = book.exportState()
    expect(after.bornCount).toBe(before.bornCount)
    expect(after.used).toEqual(before.used)
  })

  test('an unknown body seen alive in a frame is registered by observeFrame', () => {
    const book = new NameBook(6)
    silenceWarnings(() => book.observeFrame(frameOf([{ id: 77, kind: Kind.Star }]), 0, NO_CTX))
    expect(book.recordOfBody(77)).toBeDefined()
    expect(book.nameOfBody(77)).toBeDefined()
  })

  test('applying the same events with and without interleaved lookups gives the same names', () => {
    const events: BookInput[] = [...bornRange(1, 80), collision(5, 6, 90, Kind.Star, 6), ...bornRange(81, 120)]
    const plain = new NameBook(8)
    plain.apply(events, NO_CTX)
    const probed = new NameBook(8)
    for (const event of events) {
      probed.apply([event], NO_CTX)
      probed.nameOfBody(1)
      probed.recordOfBody(5)
      probed.tagOfBody(5)
      probed.successorOf(6)
    }
    const ids = Array.from({ length: 120 }, (_, i) => i + 1)
    expect(ids.map((id) => probed.nameOfBody(id))).toEqual(ids.map((id) => plain.nameOfBody(id)))
  })
})

describe('name book, lineage', () => {
  test('a dying star hands its name to the remnant', () => {
    const book = new NameBook(2)
    book.apply([born(1)], NO_CTX)
    const original = book.nameOfBody(1)
    book.apply([fr('starDied', 5, 1, 2, { end: 'whiteDwarf', supernova: false })], NO_CTX)
    expect(book.recordOfBody(1)).toBeUndefined()
    expect(book.nameOfBody(2)).toBe(original)
    expect(book.successorOf(1)).toBe(2)
  })

  test('the heavier star keeps its name and remembers the other', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    const name1 = book.nameOfBody(1) ?? ''
    const name2 = book.nameOfBody(2) ?? ''
    book.apply([collision(1, 2, 3, Kind.Star, 2)], NO_CTX)
    expect(book.nameOfBody(3)).toBe(name2)
    const winner = book.recordOfBody(3)
    expect(winner?.swallowed).toEqual([name1])
    expect(winner?.swallowedCount).toBe(1)
    expect(book.nameOfBody(1)).toBe(name1)
  })

  test('a player name beats a heavier generated name', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    expect(book.rename(1, 'Lighthouse', 3).ok).toBe(true)
    book.apply([collision(1, 2, 3, Kind.Star, 2)], NO_CTX)
    expect(book.nameOfBody(3)).toBe('Lighthouse')
  })

  test('two player names: the heavier wins and the other ends mergedInto', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    book.rename(1, 'Lighthouse', 3)
    book.rename(2, 'Beacon', 3)
    book.apply([collision(1, 2, 3, Kind.Star, 2)], NO_CTX)
    expect(book.nameOfBody(3)).toBe('Beacon')
    expect(book.recordOfBody(3)?.swallowed).toEqual(['Lighthouse'])
  })

  test('a collision with no remnant retires both names', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    const name1 = book.nameOfBody(1) ?? ''
    const name2 = book.nameOfBody(2) ?? ''
    book.apply([collision(1, 2, -1, -1, 1)], NO_CTX)
    const retired = book.exportState().retired
    expect(retired).toContain(name1)
    expect(retired).toContain(name2)
    expect(book.validate(name1, 99)).toEqual({ ok: false, reason: 'taken' })
  })

  test('a pair split gives A and B by index, not by mass', () => {
    const book = new NameBook(3)
    book.apply([born(1)], NO_CTX)
    const base = book.recordOfBody(1)?.auto ?? ''
    book.apply([fr('starDied', 20, 1, 9, { pair: true, which: 1, end: 'neutronStar', supernova: true })], NO_CTX)
    expect(book.nameOfBody(1)).toBe(`${base} A`)
    expect(book.nameOfBody(9)).toBe(`${base} B`)
    expect(book.recordOfBody(1)?.body).toBe(1)
    expect(book.recordOfBody(9)?.letter).toBe('B')
  })

  test('a shared pair rename keeps the letters; a later rename drops the letter', () => {
    const book = new NameBook(3)
    book.apply([born(1)], NO_CTX)
    book.observeFrame(frameOf([{ id: 1, kind: Kind.Star, pair: 1 }]), 0, NO_CTX)
    expect(book.rename(1, 'Lighthouse', 5).ok).toBe(true)
    book.apply([fr('starDied', 20, 1, 9, { pair: true, which: 0, end: 'neutronStar', supernova: true })], NO_CTX)
    expect(book.nameOfBody(9)).toBe('Lighthouse A')
    expect(book.nameOfBody(1)).toBe('Lighthouse B')
    expect(book.rename(9, 'Beacon', 30).ok).toBe(true)
    expect(book.nameOfBody(9)).toBe('Beacon')
  })

  test('Type Ia retires the dwarf\'s lettered name', () => {
    const book = new NameBook(3)
    book.apply([born(1)], NO_CTX)
    const base = book.recordOfBody(1)?.auto ?? ''
    book.apply([fr('typeIa', 20, 1, -1), fr('pairBroken', 20, 1, -1, { cause: 'typeIa', lost: 1 })], NO_CTX)
    expect(book.exportState().retired).toContain(`${base} B`)
    expect(book.nameOfBody(1)).toBe(`${base} A`)
  })

  test('a swallowed star ends and the hole remembers it', () => {
    const book = new NameBook(4)
    book.apply([born(1)], NO_CTX)
    const starName = book.nameOfBody(1) ?? ''
    silenceWarnings(() => book.apply([fr('blackHoleCapture', 9, 2, 1, { tidal: false })], NO_CTX))
    const hole = book.recordOfBody(2)
    expect(hole?.swallowed).toEqual([starName])
    expect(book.nameOfBody(1)).toBe(starName)
    expect(book.adopted()).toEqual([])
  })

  test('compactAbsorbed follows the winner rule', () => {
    const book = new NameBook(5)
    book.apply([born(1), born(2)], NO_CTX)
    const name1 = book.nameOfBody(1) ?? ''
    book.apply([{ type: 'compactAbsorbed', time: 5, x: 0, y: 0, keepId: 1, lostId: 2, keepKind: Kind.WhiteDwarf, lostKind: Kind.WhiteDwarf }], NO_CTX)
    expect(book.nameOfBody(1)).toBe(name1)
    expect(book.recordOfBody(2)).toBeUndefined()

    const other = new NameBook(5)
    other.apply([born(1), born(2)], NO_CTX)
    other.rename(2, 'Ember', 3)
    other.apply([{ type: 'compactAbsorbed', time: 5, x: 0, y: 0, keepId: 1, lostId: 2, keepKind: Kind.WhiteDwarf, lostKind: Kind.WhiteDwarf }], NO_CTX)
    expect(other.nameOfBody(1)).toBe('Ember')
  })

  test('a compact body swallowed by a hole ends there and the hole keeps its name', () => {
    const book = new NameBook(5)
    book.apply([born(1), born(2)], NO_CTX)
    const victimName = book.nameOfBody(2) ?? ''
    const holeName = book.nameOfBody(1) ?? ''
    book.apply([{ type: 'compactAbsorbed', time: 5, x: 0, y: 0, keepId: 1, lostId: 2, keepKind: Kind.BlackHole, lostKind: Kind.WhiteDwarf }], NO_CTX)
    expect(book.nameOfBody(1)).toBe(holeName)
    expect(book.recordOfBody(1)?.swallowed).toEqual([victimName])
    expect(book.recordOfBody(2)).toBeUndefined()
  })

  test('two holes merge and a player name on the lost hole moves to the kept body', () => {
    const book = new NameBook(6)
    silenceWarnings(() =>
      book.observeFrame(frameOf([{ id: 5, kind: Kind.BlackHole }, { id: 6, kind: Kind.BlackHole }]), 0, NO_CTX),
    )
    book.rename(6, 'Lighthouse', 2)
    book.apply([fr('holesMerged', 9, 5, 6, { central: false })], NO_CTX)
    expect(book.nameOfBody(5)).toBe('Lighthouse')
    expect(book.recordOfBody(6)).toBeUndefined()
  })

  test('an adopted star that vanishes for two seconds is lost and its story says so', () => {
    const book = new NameBook(7)
    book.apply([born(1)], NO_CTX)
    book.rename(1, 'Lighthouse', 5)
    book.observeFrame(frameOf([{ id: 1, kind: Kind.Star }], 5), 0, NO_CTX)
    expect(book.observeFrame(frameOf([], 6), 1000, NO_CTX)).toEqual([])
    expect(book.observeFrame(frameOf([], 6), 2900, NO_CTX)).toEqual([])
    const changes = book.observeFrame(frameOf([], 7), 3100, NO_CTX)
    expect(changes.length).toBe(1)
    expect(changes[0].ended).toBe(true)
    expect(changes[0].story.kind).toBe('lost')
    expect(book.adopted()[0].ended?.kind).toBe('lost')
  })

  test('a red giant is announced once for an adopted star', () => {
    const book = new NameBook(7)
    book.apply([born(1)], NO_CTX)
    book.rename(1, 'Lighthouse', 5)
    const giant = frameOf([{ id: 1, kind: Kind.Star, flags: Flag.Giant }], 6)
    expect(book.observeFrame(giant, 0, NO_CTX).map((c) => c.story.kind)).toEqual(['giant'])
    expect(book.observeFrame(giant, 16, NO_CTX)).toEqual([])
  })

  test('apply freezes subject, other, winner and adopted onto each record before the loser\'s name retires', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    const name2 = book.nameOfBody(2)
    book.rename(1, 'Lighthouse', 4)
    const merger = collision(1, 2, 3, Kind.Star, 2)
    book.apply([merger], NO_CTX)
    expect(merger.names).toEqual({
      subject: 'Lighthouse',
      other: name2,
      remnant: 'Lighthouse',
      winner: 'subject',
      outcome: 'absorbs',
      adopted: 1,
    })
  })
})

describe('name book, player names', () => {
  test('validate rejects 21 characters, emoji, and a taken name in any case', () => {
    const book = new NameBook(2)
    book.apply([born(1), born(2)], NO_CTX)
    const auto1 = book.recordOfBody(1)?.auto ?? ''
    const auto2 = book.recordOfBody(2)?.auto ?? ''
    expect(book.validate('a'.repeat(21), 1)).toEqual({ ok: false, reason: 'tooLong' })
    expect(book.validate('a'.repeat(20), 1)).toEqual({ ok: true, name: 'a'.repeat(20) })
    expect(book.validate('Vela 🌟', 1)).toEqual({ ok: false, reason: 'badChars' })
    expect(book.validate(auto2.toUpperCase(), 1)).toEqual({ ok: false, reason: 'taken' })
    expect(book.validate(auto1.toUpperCase(), 1)).toEqual({ ok: true, name: auto1.toUpperCase() })
  })

  test('empty rename restores the generated name and releases the star', () => {
    const book = new NameBook(2)
    book.apply([born(1)], NO_CTX)
    const auto = book.recordOfBody(1)?.auto ?? ''
    expect(book.rename(1, 'Lighthouse', 3)).toMatchObject({ ok: true, restored: false })
    expect(book.adopted().length).toBe(1)
    expect(book.rename(1, '   ', 4)).toMatchObject({ ok: true, restored: true })
    const rec = book.recordOfBody(1)
    expect(rec?.given).toBeUndefined()
    expect(rec?.adoptedAt).toBeUndefined()
    expect(book.nameOfBody(1)).toBe(auto)
    expect(book.adopted()).toEqual([])
  })

  test('saved names apply at birth and reproduce the same generated names', () => {
    const first = new NameBook(3)
    first.apply(bornRange(1, 30), NO_CTX)
    expect(first.rename(3, 'Lighthouse', 50).ok).toBe(true)
    const saved = first.savedNames()
    const second = new NameBook(3, saved)
    second.apply(bornRange(1, 30), NO_CTX)
    const ids = Array.from({ length: 30 }, (_, i) => i + 1)
    expect(autosOf(second, ids)).toEqual(autosOf(first, ids))
    expect(second.recordOfBody(3)?.given).toBe('Lighthouse')
    expect(second.recordOfBody(3)?.adoptedAt).toBeDefined()
  })

  test('export then import round-trips', () => {
    const first = new NameBook(3)
    const events: BookInput[] = [...bornRange(1, 30), collision(4, 5, 40, Kind.Star, 5), fr('starDied', 12, 6, 41, { end: 'blackHole', supernova: true })]
    first.apply(events, NO_CTX)
    first.rename(7, 'Beacon', 20)
    const state: NameBookState = JSON.parse(JSON.stringify(first.exportState()))
    const second = new NameBook(3)
    second.importState(state)
    const later = bornRange(31, 60)
    first.apply(later, NO_CTX)
    second.apply(later, NO_CTX)
    const ids = Array.from({ length: 60 }, (_, i) => i + 1)
    expect(ids.map((id) => second.nameOfBody(id))).toEqual(ids.map((id) => first.nameOfBody(id)))
    expect(second.adopted().map((r) => r.key)).toEqual(first.adopted().map((r) => r.key))
  })
})

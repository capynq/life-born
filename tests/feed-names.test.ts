import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { NameBook, type BookContext } from '../src/names/book'
import { systemOfStar } from '../src/systems/seed'
import { recordDraft, describeRecord, type FeedWorld } from '../src/ui/feedPolicy'
import { say } from '../src/ui/messages'
import type { FeedRecord } from '../src/worker/feed'

const CTX: BookContext = {
  galaxyNameOfBody: () => 'Veniarmo',
  heartTitleOf: (id) => (id === 9 ? 'Heart of Veniarmo' : null),
  hostOfSystem: () => undefined,
  massOf: () => undefined,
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
    planetName: (id, index) => `LB-${id} ${'bcdef'[index] ?? 'z'}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => 'Veniarmo',
  }
}

function rec(type: FeedRecord['type'], extra: Partial<FeedRecord> = {}): FeedRecord {
  return { type, time: 10, subjectId: 1, otherId: 2, x: 0, y: 0, value: 1, ...extra }
}

describe('named log rows', () => {
  test("a merger logs 'Vela absorbs Orin'", () => {
    const r = rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star, heavyId: 1 }, names: { subject: 'Vela', other: 'Orin', winner: 'subject', outcome: 'absorbs' } })
    expect(describeRecord(r, world()).text).toBe('Vela absorbs Orin')
  })

  test('a merger into a black hole says so', () => {
    const r = rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.BlackHole, heavyId: 2 }, names: { subject: 'Vela', other: 'Orin', winner: 'other', outcome: 'absorbs' } })
    expect(describeRecord(r, world()).text).toBe('Orin absorbs Vela · a black hole forms')
  })

  test('a tidal disruption logs the hole label and the star name', () => {
    const r = rec('blackHoleCapture', { subjectId: 9, extra: { tidal: true }, names: { hole: 'Heart of Veniarmo', other: 'Orin', outcome: 'torn' } })
    expect(describeRecord(r, world()).text).toBe('The Heart of Veniarmo tears Orin apart')
  })

  test('a swallow by a plain hole logs the hole name', () => {
    const r = rec('blackHoleCapture', { subjectId: 3, extra: { tidal: false }, names: { hole: 'Kesu', other: 'Orin', outcome: 'swallowed' } })
    expect(describeRecord(r, world()).text).toBe('Kesu swallows Orin')
  })

  test('a collision with no remnant logs both names', () => {
    const r = rec('starCollision', { extra: { remnantId: -1, remnantKind: -1 }, names: { subject: 'Vela', other: 'Orin', outcome: 'scattered' } })
    expect(describeRecord(r, world()).text).toBe('Vela and Orin collide · dust scatters')
  })

  test('a dead star swallowed by a hole logs the hole and the dead star', () => {
    const r = rec('compactAbsorbed', { extra: { keepKind: Kind.BlackHole, lostKind: Kind.WhiteDwarf }, names: { hole: 'Kesu', other: 'Vela' } })
    expect(describeRecord(r, world()).text).toBe('Kesu swallows Vela')
  })

  test('a row drafted after the book has moved on still shows the names frozen at event time', () => {
    const book = new NameBook(5)
    const born = [rec('starBorn', { subjectId: 1, otherId: -1 }), rec('starBorn', { subjectId: 2, otherId: -1 })]
    book.apply(born, CTX)
    const merger = rec('starCollision', { subjectId: 1, otherId: 2, extra: { remnantId: 3, remnantKind: Kind.Star, heavyId: 1 } })
    book.apply([merger], CTX)
    const winnerName = merger.names?.subject
    expect(winnerName).toBeDefined()
    const frozen = describeRecord(merger, world()).text
    book.rename(1, 'Lighthouse', 20)
    expect(recordDraft(merger, world()).text).toBe(frozen)
    expect(frozen.startsWith(`${winnerName} absorbs`)).toBe(true)
  })

  test('a record without names falls back to today wording', () => {
    expect(describeRecord(rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star } }), world()).text).toBe(say('starCollision').text)
    expect(describeRecord(rec('blackHoleCapture', { extra: { tidal: false } }), world()).text).toBe(say('blackHoleSwallows').text)
    expect(describeRecord(rec('compactAbsorbed', { extra: { keepKind: Kind.WhiteDwarf, lostKind: Kind.WhiteDwarf } }), world()).text).toBe(say('compactAbsorbed').text)
  })

  test('a partly named row falls back field by field', () => {
    const r = rec('starCollision', { extra: { remnantId: 4, remnantKind: Kind.Star }, names: { subject: 'Vela' } })
    expect(describeRecord(r, world()).text).toBe(say('starCollision').text)
  })

  test('a planet lost from a named star reads "<Name> <letter>" and its loss group is named for the galaxy', () => {
    const host = Array.from({ length: 300 }, (_, i) => i + 1).find((id) => systemOfStar(1, id).planets.length > 0)
    expect(host).toBeDefined()
    const id = host ?? 0
    const book = new NameBook(1)
    book.apply([rec('starBorn', { subjectId: id, otherId: -1 })], CTX)
    const starName = book.recordOfBody(id)?.auto ?? ''
    const stripped = rec('planetStripped', { subjectId: id, otherId: -1, value: 0, extra: { cause: 'swallowed' } })
    book.apply([stripped], CTX)
    const planet = stripped.names?.planet ?? ''
    expect(stripped.names?.subject).toBe(starName)
    expect(planet.startsWith(`${starName} `)).toBe(true)
    expect(planet).not.toMatch(/^LB-/)
    expect(describeRecord(stripped, world()).text).toBe(say('planetBlackHole', planet).text)
    expect(recordDraft(stripped, world()).groupLabel).toBe('Veniarmo')
    book.rename(id, 'Lighthouse', 20)
    expect(recordDraft(stripped, world()).groupLabel).toBe('Veniarmo')
  })
})

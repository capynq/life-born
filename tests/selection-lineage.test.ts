import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { NameBook, type BookContext, type BookInput } from '../src/names/book'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import { endedStatusText } from '../src/ui/describe'

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function fr(type: FeedType, time: number, subjectId: number, otherId: number, extra?: Record<string, number | string | boolean>): FeedRecord {
  return { type, time, subjectId, otherId, x: 0, y: 0, value: 0, extra }
}

function born(id: number): BookInput {
  return fr('starBorn', id, id, -1)
}

describe('selection follows the name', () => {
  test('the card follows a star into its remnant', () => {
    const book = new NameBook(2)
    book.apply([born(10)], NO_CTX)
    book.rename(10, 'Lighthouse', 1)
    book.apply([fr('starDied', 20, 10, 50, { end: 'whiteDwarf' })], NO_CTX)
    expect(book.successorOf(10)).toBe(50)
  })

  test('the card follows the winner of a merger', () => {
    const book = new NameBook(2)
    book.apply([born(10), born(11)], NO_CTX)
    book.rename(11, 'Orin', 2)
    book.apply([fr('starCollision', 20, 10, 11, { remnantId: 30, remnantKind: Kind.Star, heavyId: 10 })], NO_CTX)
    expect(book.successorOf(10)).toBe(30)
    expect(book.successorOf(11)).toBe(30)
    expect(book.nameOfBody(30)).toBe('Orin')
  })

  test('an ended star shows its ending sentence before the card closes', () => {
    const book = new NameBook(2)
    book.apply([born(10), born(60)], NO_CTX)
    book.rename(10, 'Lighthouse', 1)
    book.apply([fr('blackHoleCapture', 20, 60, 10, { tidal: false })], NO_CTX)
    expect(book.successorOf(10)).toBeNull()
    expect(book.endingOf(10)).toContain('Lighthouse was swallowed by')
  })

  test('a swallowed star remembers the hole that took it, a scattered one its partner', () => {
    const book = new NameBook(2)
    book.apply([born(10), born(60), born(11), born(12)], NO_CTX)
    book.apply([fr('blackHoleCapture', 20, 60, 10, { tidal: false })], NO_CTX)
    expect(book.endedByOf(10)?.id).toBe(60)
    book.apply([fr('starCollision', 30, 11, 12, { remnantId: -1, remnantKind: -1, heavyId: 11 })], NO_CTX)
    expect(book.endedByOf(11)?.id).toBe(12)
    expect(book.endedByOf(12)?.id).toBe(11)
    expect(book.endedByOf(99)).toBeUndefined()
  })

  test("an ended star's card shows its ending, not a stale stage or a wrong swallowed note", () => {
    const book = new NameBook(2)
    book.apply([born(10), born(11)], NO_CTX)
    book.rename(10, 'Lighthouse', 1)
    book.apply([fr('starCollision', 20, 10, 11, { remnantId: -1, remnantKind: -1, heavyId: 10 })], NO_CTX)
    const ending = book.endingOf(10)
    expect(ending).toContain('scattered')
    expect(endedStatusText(ending)).toBe(ending ?? '')
    expect(endedStatusText(ending)).not.toContain('Swallowed')
    expect(endedStatusText(undefined)).toBe('No longer in view')
  })
})

import { describe, expect, test } from 'bun:test'
import { NameBook, type BookContext, type BookInput } from '../src/names/book'
import type { FeedRecord, FeedType } from '../src/worker/feed'
import { endingLine, livingLine, yourStarRows } from '../src/ui/yourStars'
import { SAVED_EMPTY } from '../src/ui/savedList'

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

describe('Your stars list', () => {
  test('living stars list first and jump to the current body after a death', () => {
    const book = new NameBook(2)
    book.apply([born(10), born(11), born(60)], NO_CTX)
    book.rename(10, 'Lighthouse', 1)
    book.rename(11, 'Orin', 2)
    book.apply([fr('starDied', 20, 10, 50, { end: 'whiteDwarf' })], NO_CTX)
    book.apply([fr('blackHoleCapture', 30, 60, 11, { tidal: false })], NO_CTX)
    const rows = yourStarRows(book.adopted(), () => 'state')
    expect(rows.map((r) => r.name)).toEqual(['Lighthouse', 'Orin'])
    expect(rows[0].ended).toBe(false)
    expect(rows[0].body).toBe(50)
    expect(rows[1].ended).toBe(true)
  })

  test('an ended star shows its ending and expands its story', () => {
    const book = new NameBook(2)
    book.apply([born(11), born(60)], NO_CTX)
    book.rename(11, 'Orin', 2)
    book.apply([fr('blackHoleCapture', 30, 60, 11, { tidal: false })], NO_CTX)
    const [row] = yourStarRows(book.adopted(), () => 'state')
    expect(row.ended).toBe(true)
    expect(row.story.map((entry) => entry.kind)).toEqual(['adopted', 'swallowed'])
    const record = book.record(11)
    expect(record === undefined ? '' : endingLine(record, { time: 0, epochTime: 0 })).toContain('swallowed by')
  })

  test('the empty state explains how to bookmark', () => {
    expect(SAVED_EMPTY).toBe('Save a body from its card, or press B, to keep it here')
    expect(yourStarRows([], () => '')).toEqual([])
  })

  test('a split pair lists two stars', () => {
    const book = new NameBook(2)
    book.apply([born(10)], NO_CTX)
    book.rename(10, 'Lighthouse', 1)
    book.apply([fr('starDied', 20, 10, 70, { pair: true, which: 0, supernova: true, end: 'neutronStar' })], NO_CTX)
    const rows = yourStarRows(book.adopted(), () => '')
    expect(rows.map((r) => r.name).sort()).toEqual(['Lighthouse A', 'Lighthouse B'])
  })

  test('a living star names its kind and galaxy', () => {
    expect(livingLine('RED GIANT', 'Veniarmo')).toBe('red giant · in Veniarmo')
    expect(livingLine('STAR', '')).toBe('star')
  })
})

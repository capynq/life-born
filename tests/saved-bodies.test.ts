import { describe, expect, test } from 'bun:test'
import { SavedBook, refFor } from '../src/app/savedBodies'

describe('saved bodies', () => {
  test('star bookmarks toggle and keep their order', () => {
    const book = new SavedBook(() => [])
    expect(book.toggle({ kind: 'star', id: 4 })).toBe(true)
    expect(book.toggle({ kind: 'star', id: 9 })).toBe(true)
    expect(book.has(4)).toBe(true)
    expect(book.rows).toEqual([{ kind: 'star', id: 4 }, { kind: 'star', id: 9 }])
    expect(book.toggle({ kind: 'star', id: 4 })).toBe(false)
    expect(book.has(4)).toBe(false)
    expect(book.rows).toEqual([{ kind: 'star', id: 9 }])
  })

  test('planets and moons are kept apart from their star', () => {
    const book = new SavedBook(() => [])
    book.toggle({ kind: 'planet', id: 9, planet: 2 })
    book.toggle({ kind: 'moon', id: 9, planet: 2, moon: 0 })
    expect(book.hasRef({ kind: 'planet', id: 9, planet: 2 })).toBe(true)
    expect(book.bookmarked(9)).toBe(false)
    expect(book.isSavedSubject({ kind: 'planet', id: 9, planetIndex: 2 })).toBe(true)
    expect(book.isSavedSubject({ kind: 'planet', id: 9, planetIndex: 3 })).toBe(false)
  })

  test('a card bookmark follows the selected planet or moon', () => {
    expect(refFor(5, null)).toEqual({ kind: 'star', id: 5 })
    expect(refFor(5, { index: 1, name: 'b', moon: null })).toEqual({ kind: 'planet', id: 5, planet: 1 })
    expect(refFor(5, { index: 1, name: 'b', moon: 0 })).toEqual({ kind: 'moon', id: 5, planet: 1, moon: 0 })
    expect(refFor(null, null)).toBeNull()
  })

  test('adopted stars count as saved and cannot be unbookmarked here', () => {
    const book = new SavedBook(() => [7])
    expect(book.has(7)).toBe(true)
    expect(book.bookmarked(7)).toBe(false)
    expect(book.toggle({ kind: 'star', id: 7 })).toBe(true)
    expect(book.rows).toEqual([])
  })

  test('nothing saved imports empty, unknown entries are dropped, and export is a copy', () => {
    const book = new SavedBook(() => [])
    book.importState(undefined)
    expect(book.rows).toEqual([])
    book.importState([{ kind: 'star', id: 3 }, { kind: 'bogus', id: 2 } as never])
    expect(book.rows).toEqual([{ kind: 'star', id: 3 }])
    const out = book.exportState()
    out[0].id = 99
    expect(book.rows[0]).toEqual({ kind: 'star', id: 3 })
  })
})

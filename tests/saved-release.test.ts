import { describe, expect, test } from 'bun:test'
import { NameBook } from '../src/names/book'
import type { NameRecord } from '../src/names/bookTypes'
import { savedRowsOf, type SavedRowsDeps } from '../src/app/savedRows'
import { SavedBook } from '../src/app/savedBodies'
import type { BookContext } from '../src/names/book'

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function endedWithoutBody(): NameBook {
  const book = new NameBook(1)
  book.apply([{ type: 'starBorn', time: 1, subjectId: 10, otherId: -1, x: 0, y: 0, value: 0 }], NO_CTX)
  book.rename(10, 'Lighthouse', 2)
  const state = book.exportState()
  const rec = state.records.find((r) => r.adoptedAt !== undefined) as NameRecord
  rec.body = null
  rec.ended = { kind: 'typeIa', time: 5, x: 0, y: 0 }
  const restored = new NameBook(1)
  restored.importState(state)
  return restored
}

function depsFor(book: NameBook, released: number[]): SavedRowsDeps {
  return {
    seed: 1,
    book: new SavedBook(() => []),
    adopted: () => book.adopted(),
    latest: () => null,
    lookup: { slotAt: () => { throw new Error('unused') }, hostSpecOf: () => { throw new Error('unused') }, worldStateOf: () => { throw new Error('unused') }, hostLookOf: () => { throw new Error('unused') } },
    bodyTitle: () => '',
    focus: () => {},
    jumpToStar: () => {},
    showPlaceOf: () => {},
    selectStar: () => {},
    release: () => {},
    releaseKey: (key) => {
      released.push(key)
      book.releaseKey(key)
    },
  }
}

describe('saved rows can all be removed', () => {
  test('an ended adopted star without a body id gets a remove button that releases its name', () => {
    const book = endedWithoutBody()
    const rec = book.adopted()[0]
    expect(rec.body).toBeNull()
    const released: number[] = []
    const rows = savedRowsOf(depsFor(book, released))
    const row = rows.find((r) => r.key === `a${rec.key}`)
    expect(row?.unsave).toBeDefined()
    row?.unsave?.()
    expect(released).toEqual([rec.key])
    expect(book.adopted()).toEqual([])
    expect(savedRowsOf(depsFor(book, []))).toEqual([])
    expect(book.nameOfBody(10)).toBeUndefined()
  })

  test('releasing an unknown key does nothing', () => {
    const book = new NameBook(1)
    expect(book.releaseKey(999).ok).toBe(false)
  })
})

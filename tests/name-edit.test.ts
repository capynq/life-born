import { describe, expect, test } from 'bun:test'
import { NameBook, type BookContext } from '../src/names/book'
import { editKeyOf, nameWriteOf, REASON_TEXT, renameStillValid, routeEditKey, type KeyLike } from '../src/ui/nameEdit'
import type { FeedRecord } from '../src/worker/feed'

const CTX: BookContext = { galaxyNameOfBody: () => undefined, heartTitleOf: () => null, hostOfSystem: () => undefined, massOf: () => undefined }

function keyEvent(key: string): KeyLike & { stopped: boolean; prevented: boolean } {
  const event = {
    key,
    stopped: false,
    prevented: false,
    stopPropagation() {
      event.stopped = true
    },
    preventDefault() {
      event.prevented = true
    },
  }
  return event
}

function born(id: number): FeedRecord {
  return { type: 'starBorn', time: id, subjectId: id, otherId: -1, x: 0, y: 0, value: 1 }
}

describe('name editor keys', () => {
  test('Enter saves, Escape cancels, empty restores', () => {
    expect(editKeyOf('Enter')).toBe('commit')
    expect(editKeyOf('Escape')).toBe('cancel')
    const book = new NameBook(3)
    book.apply([born(1)], CTX)
    expect(book.rename(1, 'Lighthouse', 5)).toMatchObject({ ok: true, restored: false })
    expect(book.rename(1, '   ', 6)).toMatchObject({ ok: true, restored: true })
    expect(book.recordOfBody(1)?.given).toBeUndefined()
    expect(book.recordOfBody(1)?.adoptedAt).toBeUndefined()
  })

  test('an invalid name keeps the editor open with a reason', () => {
    const book = new NameBook(3)
    book.apply([born(1), born(2)], CTX)
    expect(book.validate('x'.repeat(21), 1)).toEqual({ ok: false, reason: 'tooLong' })
    expect(book.validate('Cafeé', 1)).toEqual({ ok: false, reason: 'badChars' })
    const other = book.recordOfBody(2)?.auto ?? ''
    expect(book.validate(other.toUpperCase(), 1)).toEqual({ ok: false, reason: 'taken' })
    expect(REASON_TEXT.tooLong.length).toBeGreaterThan(0)
    expect(REASON_TEXT.badChars).toBe("Letters, digits, spaces, - and ' only")
  })

  test('Q and Esc typed in the editor do not reach the game', () => {
    const q = keyEvent('q')
    let committed = 0
    let cancelled = 0
    routeEditKey(q, () => committed++, () => cancelled++)
    expect(q.stopped).toBe(true)
    expect(q.prevented).toBe(false)
    expect(committed + cancelled).toBe(0)

    const esc = keyEvent('Escape')
    routeEditKey(esc, () => committed++, () => cancelled++)
    expect(esc.stopped).toBe(true)
    expect(esc.prevented).toBe(true)
    expect(cancelled).toBe(1)
    expect(committed).toBe(0)
  })

  test('the edit cancels when the selection changes', () => {
    expect(renameStillValid(4, 4)).toBe(true)
    expect(renameStillValid(4, 5)).toBe(false)
    expect(renameStillValid(4, null)).toBe(false)
    expect(renameStillValid(null, null)).toBe(false)
  })

  test('the title is not overwritten while editing', () => {
    expect(nameWriteOf(true, 'Vela')).toBeUndefined()
    expect(nameWriteOf(false, 'Vela')).toBe('Vela')
  })
})

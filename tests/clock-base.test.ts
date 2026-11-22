import { expect, test } from 'bun:test'
import { NameBook, type BookContext } from '../src/names/book'
import { captionFor } from '../src/ui/photoMode'
import { endingLine } from '../src/ui/yourStars'
import { ageAt, formatYearsShort, yearsOf } from '../src/ui/timeScale'

const NO_CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

test('Story, saved and photo times count from the bang, the same as the Timeline', () => {
  const clock = { time: 100, epochTime: 90 }
  const book = new NameBook(2)
  book.apply([{ type: 'starBorn', time: 11, subjectId: 11, otherId: -1, x: 0, y: 0, value: 0 }, { type: 'starBorn', time: 60, subjectId: 60, otherId: -1, x: 0, y: 0, value: 0 }], NO_CTX)
  book.rename(11, 'Orin', 2)
  book.apply([{ type: 'blackHoleCapture', time: 30, subjectId: 60, otherId: 11, x: 0, y: 0, value: 0, extra: { tidal: false } }], NO_CTX)
  const record = book.record(11)
  const timeline = formatYearsShort(yearsOf(ageAt(30, clock)))
  expect(timeline).toBe('56 MYR')
  expect(record === undefined ? '' : endingLine(record, clock)).toContain(`· ${timeline}`)
  expect(captionFor(null, 30, clock)).toBe('56 MYR after the Big Bang')
})

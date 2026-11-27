import { describe, expect, test } from 'bun:test'
import { HueBook, PATTERNS } from '../src/render/civHues'
import { CIV_HUES } from '../src/render/civInk'

const look = (book: HueBook, civ: number): string => `${book.hueOf(civ)}:${book.patternOf(civ)}`

function distinctLooks(book: HueBook, civs: readonly number[]): boolean {
  return new Set(civs.map((c) => look(book, c))).size === civs.length
}

describe('civs of one hue are told apart by a texture (LB-124)', () => {
  test('a crowded galaxy: no two neighbours share hue and texture while a free pair exists, and each repeat hue carries a texture', () => {
    for (const n of [9, 12, 20, CIV_HUES * PATTERNS]) {
      const book = new HueBook()
      const civs = Array.from({ length: n }, (_, k) => k + 1)
      book.assign(civs, () => -1, (c) => 100 - c, () => civs)
      expect(civs.every((c) => book.hueOf(c) >= 0)).toBe(true)
      expect(distinctLooks(book, civs)).toBe(true)
      const byHue = new Map<number, number[]>()
      for (const c of civs) {
        byHue.set(book.hueOf(c), [...(byHue.get(book.hueOf(c)) ?? []), c])
      }
      expect(byHue.size).toBe(Math.min(n, CIV_HUES))
    }
  })

  test('civs that arrive one by one (founded over time, seen out of view first) still never repeat a look among their galaxy', () => {
    const book = new HueBook()
    const galaxy: number[] = []
    for (let civ = 1; civ <= 24; civ++) {
      galaxy.push(civ)
      if (civ % 3 === 0) {
        book.fill([civ], new Set(galaxy.slice(0, 4)), () => -1, () => galaxy)
      } else {
        book.assign([...galaxy], () => -1, () => 0, () => galaxy)
      }
    }
    expect(distinctLooks(book, galaxy)).toBe(true)
  })

  test('a look is kept for the civ’s life: later passes, another order, other sizes and the civs of another galaxy coming into view change nothing', () => {
    const book = new HueBook()
    const a = Array.from({ length: 14 }, (_, k) => k + 1)
    book.assign(a, () => -1, () => 0, () => a)
    const before = a.map((c) => look(book, c))
    const b = Array.from({ length: 10 }, (_, k) => k + 40)
    book.assign([...a, ...b], () => -1, (c) => c, (c) => (c >= 40 ? b : a))
    book.fill(a, new Set(b), () => -1, () => a)
    book.assign([...a].reverse(), () => -1, (c) => -c, () => a)
    expect(a.map((c) => look(book, c))).toEqual(before)
    expect(distinctLooks(book, b)).toBe(true)
  })

  test('a reload deals the same looks again for the same civs in the same order', () => {
    const deal = (): string[] => {
      const book = new HueBook()
      const civs = Array.from({ length: 13 }, (_, k) => k + 1)
      book.assign(civs, () => -1, (c) => (c * 7) % 5, () => civs)
      return civs.map((c) => look(book, c))
    }
    expect(deal()).toEqual(deal())
  })
})

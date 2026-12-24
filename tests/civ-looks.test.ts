import { describe, expect, test } from 'bun:test'
import { HueBook, PATTERNS, type People } from '../src/render/civHues'
import { CIV_HUES } from '../src/render/civInk'

const look = (book: HueBook, civ: number): string => `${book.hueOf(civ)}:${book.patternOf(civ)}`

function distinctLooks(book: HueBook, civs: readonly number[]): boolean {
  return new Set(civs.map((c) => look(book, c))).size === civs.length
}

/* Peoples by id: born a year apart, in galaxy 1 unless told. */
const peoples = (n: number, of: (civ: number) => Partial<People> = () => ({})): People[] =>
  Array.from({ length: n }, (_, civ) => ({ parent: -1, born: civ, birthGalaxy: 1, ...of(civ) }))

function dealt(list: readonly People[], book = new HueBook()): HueBook {
  book.deal(list.length - 1, (civ) => list[civ])
  return book
}

const ids = (n: number): number[] => Array.from({ length: n }, (_, k) => k)
const looks = (book: HueBook, n: number): string[] => ids(n).map((c) => look(book, c))

describe('civs of one hue are told apart by a texture (LB-124)', () => {
  test('a crowded galaxy: no two neighbours share hue and texture while a free pair exists, and each repeat hue carries a texture', () => {
    for (const n of [9, 12, 20, CIV_HUES * PATTERNS]) {
      const book = dealt(peoples(n))
      expect(ids(n).every((c) => book.hueOf(c) >= 0)).toBe(true)
      expect(distinctLooks(book, ids(n))).toBe(true)
      expect(new Set(ids(n).map((c) => book.hueOf(c))).size).toBe(Math.min(n, CIV_HUES))
    }
  })
})

describe('a people keeps its colour for life (LB-145)', () => {
  const HISTORY = peoples(90, (civ) => ({ parent: civ > 8 && civ % 3 === 0 ? civ - 7 : -1, birthGalaxy: civ % 4, ended: civ % 5 === 0 ? civ + 30 : undefined }))

  test('dealt one by one as they are founded, or all at once by a page opened later, every people holds the same look', () => {
    const live = new HueBook()
    for (let n = 1; n <= HISTORY.length; n++) {
      const year = HISTORY[n - 1].born
      dealt(HISTORY.slice(0, n).map((one) => ({ ...one, ended: one.ended !== undefined && one.ended <= year ? one.ended : undefined })), live)
    }
    expect(looks(live, HISTORY.length)).toEqual(looks(dealt(HISTORY), HISTORY.length))
  })

  test('nothing that happens later changes a look: more peoples, and the older ones ending', () => {
    const early = dealt(HISTORY.slice(0, 40).map((one) => ({ ...one, ended: one.ended !== undefined && one.ended <= HISTORY[39].born ? one.ended : undefined })))
    expect(looks(dealt(HISTORY), 40)).toEqual(looks(early, 40))
  })

  test('a newcomer takes a hue no living mate of its birth galaxy wears, never its parent\'s while another is as good', () => {
    const list = peoples(4, (civ) => ({ parent: civ === 3 ? 1 : -1 }))
    const book = dealt(list)
    expect(new Set(ids(4).map((c) => book.hueOf(c))).size).toBe(4)
    const full = dealt(peoples(CIV_HUES + 1, (civ) => ({ parent: civ === CIV_HUES ? 0 : -1 })))
    expect(full.hueOf(CIV_HUES)).not.toBe(full.hueOf(0))
  })

  test('past the hue count a newcomer repeats a hue from another galaxy, not one its galaxy-mates wear', () => {
    const half = CIV_HUES / 2
    const book = dealt(peoples(CIV_HUES + 1, (civ) => ({ birthGalaxy: civ < half || civ === CIV_HUES ? 1 : 2 })))
    expect(ids(half).map((c) => book.hueOf(c))).not.toContain(book.hueOf(CIV_HUES))
  })

  test('peoples of different galaxies that share a hue differ in texture, so a merger makes no twins', () => {
    const apart = dealt(peoples(CIV_HUES * PATTERNS, (civ) => ({ birthGalaxy: civ })))
    expect(distinctLooks(apart, ids(CIV_HUES * PATTERNS))).toBe(true)
  })

  test('the hue of a people that ended before a newcomer was born is free for it', () => {
    const living = dealt(peoples(CIV_HUES))
    const freed = dealt([...peoples(CIV_HUES, (civ) => ({ ended: civ === 2 ? 99 : undefined })), { parent: -1, born: 100, birthGalaxy: 1 }])
    expect(freed.hueOf(CIV_HUES)).toBe(living.hueOf(2))
  })
})

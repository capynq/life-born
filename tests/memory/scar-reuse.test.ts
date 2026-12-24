import { expect, test } from 'bun:test'
import { ScarBook, type ScarSource } from '../../src/app/scarBook'

const SYS = 7

/* One settled star and who holds it; each people with the stars it has lost by force. */
function read(book: ScarBook, worldYear: number, holder: number, lost: Record<number, number>): void {
  const civs = new Map(Object.entries(lost).map(([id, n]) => [Number(id), { id: Number(id), parent: -1, homeSys: 100 + Number(id), lostConflict: n }]))
  book.read({ civs, epitaphs: new Map(), count: 1, sys: [SYS], civ: [holder], colony: [1], isMark: () => false, worldYear } as unknown as ScarSource, [])
}

test('after the clock went back, the same holders are learnt again and a star taken then is told', () => {
  const book = new ScarBook()
  read(book, 100, 1, { 1: 0, 2: 0 })
  read(book, 50, 1, { 1: 0, 2: 0 })
  read(book, 60, 2, { 1: 1, 2: 0 })
  expect(book.taken.get(SYS)?.civ).toBe(2)
})

test('a people gone from a read is not known from the one before it', () => {
  const book = new ScarBook()
  read(book, 100, 1, { 1: 0, 2: 0 })
  read(book, 101, 1, { 1: 0 })
  read(book, 102, 2, { 1: 1, 2: 0 })
  expect(book.taken.size).toBe(0)
})

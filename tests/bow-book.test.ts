import { expect, test } from 'bun:test'
import { BowBook } from '../src/render/yards/bowBook'

/* The side each colony ship bows to as it leaves its slip (LB-143). */

const SYS = 7
const ship = (far: number) => ({ slot: 1, civ: 4, far })

test('a launch keeps the side it left by while it is drawn, and is forgotten once a draw goes by without it', () => {
  const book = new BowBook()
  book.begin()
  expect(book.sideOf(SYS, ship(9), 1)).toBe(1)
  book.begin()
  expect(book.sideOf(SYS, ship(9), -1)).toBe(1)
  book.begin()
  book.begin()
  expect(book.sideOf(SYS, ship(9), -1)).toBe(-1)
})

test('two launches from one slip keep a side each, by where they are bound', () => {
  const book = new BowBook()
  book.begin()
  expect([book.sideOf(SYS, ship(9), 1), book.sideOf(SYS, ship(10), -1)]).toEqual([1, -1])
  book.begin()
  expect([book.sideOf(SYS, ship(10), 1), book.sideOf(SYS, ship(9), -1)]).toEqual([-1, 1])
})

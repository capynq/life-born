import { expect, test } from 'bun:test'
import { Needs } from '../src/story/flight/needs'
import { MARK, MARKS } from '../src/story/hurt/hurt.constants'
import { Hurts } from '../src/story/hurt/hurts'

const apart = (h: Hurts): void => h.step(MARK.apart + 0.01)

test('a blow leaves its own mark, and one right after it is still the same blow', () => {
  const h = new Hurts()
  expect(h.any).toBe(false)
  expect(h.struck('leap', 0.7)).toBe(true)
  expect(h.marks).toEqual({ glass: 0, sleeve: 0.7, leg: 0 })
  expect(h.struck('bolt', 0.9)).toBe(false)
  expect(h.marks.glass).toBe(0)
})

test('the same again makes the same mark worse, and where it could get no worse he goes down', () => {
  const h = new Hurts()
  const seen = MARKS.map(() => {
    h.struck('leap', 0.7)
    apart(h)
    return [MARKS.filter((k) => h.marks[k] > 0).length, h.down]
  })
  expect(seen).toEqual([[1, false], [1, false], [1, true]])
  expect(h.marks.sleeve).toBe(1)
  expect(h.struck('leap', 0.7)).toBe(false)
  h.mend()
  expect([h.any, h.down]).toEqual([false, false])
  expect(h.struck('fall', 0.4)).toBe(true)
})

test('with a mark on every place he goes down', () => {
  const h = new Hurts()
  expect((['leap', 'wall', 'fall'] as const).map((cause) => {
    h.struck(cause, 0.4)
    apart(h)
    return h.down
  })).toEqual([false, false, true])
})

test('a small one goes by itself, a large one stays', () => {
  const h = new Hurts()
  h.struck('fall', 0.4)
  apart(h)
  h.struck('bolt', 0.9)
  expect(h.lasting).toBe(true)
  for (let s = 0; s < MARK.fades; s += 0.5) {
    h.step(0.5)
  }
  expect([h.marks.leg, h.marks.glass]).toEqual([0, 0.9])
})

test('no save keeps it, and after one he is whole', () => {
  const [one, two] = [new Needs(), new Needs()]
  const before = one.state
  one.hurts.struck('cable', 0.7)
  expect(one.state).toEqual(before)
  for (const cause of ['leap', 'wall', 'fall'] as const) {
    two.hurts.struck(cause, 0.7)
    apart(two.hurts)
  }
  expect(two.hurts.down).toBe(true)
  two.restore(before)
  expect([two.hurts.any, two.hurts.down, two.hurts.well, two.hurts.flinch]).toEqual([false, false, 0, 0])
})

test('a torn sleeve costs a little more air, and never more than that', () => {
  const spent = (much: number): number => {
    const n = new Needs()
    n.hurts.marks.sleeve = much
    const from = n.air
    for (let k = 0; k < 600; k++) {
      n.step(0.1, 0, 0)
    }
    return from - n.air
  }
  const [well, torn] = [spent(0), spent(1)]
  expect(well).toBeGreaterThan(0)
  expect(torn / well).toBeGreaterThan(1.2)
  expect(torn / well).toBeLessThan(1.7)
})

test('one sees for a moment that he was made whole, and only where something was', () => {
  const h = new Hurts()
  h.mend()
  expect(h.well).toBe(0)
  h.struck('leap', 0.7)
  h.mend()
  expect(h.well).toBe(1)
  h.step(MARK.glad + 0.01)
  expect(h.well).toBe(0)
})

test('as he is made whole the marks go from the feet up, and then none is seen', () => {
  const h = new Hurts()
  Object.assign(h.marks, { glass: 0.9, sleeve: 0.9, leg: 0.9 })
  h.mend()
  expect(h.any).toBe(false)
  const went: number[] = []
  for (let k = 0; k < 40; k++) {
    went.push(MARKS.filter((m) => h.seen.marks[m] > 0).length)
    h.step(MARK.glad / 40)
  }
  expect([...new Set(went)]).toEqual([3, 2, 1, 0])
  expect(h.seen).toBe(h)
})

import { expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import { Screen } from '../src/story/base/screen'
import { Still } from '../src/story/base/still'
import { paintLine } from '../src/story/hints/paintHints'

test('what is laid is what would have been painted, on any ground', () => {
  const ground = (): Screen => {
    const s = new Screen()
    s.size(400, 120, false)
    s.px32.forEach((_, o) => s.set(o % 400, Math.floor(o / 400), 255 * hash(o, 1), 255 * hash(o, 2), 255 * hash(o, 3)))
    return s
  }
  const still = new Still()
  let paints = 0
  const lay = (): Screen => {
    const s = ground()
    still.paint(s, 'foot', [0, 60], (p) => {
      paints++
      paintLine(p, 'foot', 0.8)
    })
    return s
  }
  const own = lay()
  const laid = [lay(), lay(), lay()].at(-1) ?? own
  expect(paints).toBe(3)
  expect(own.px32).not.toEqual(ground().px32)
  expect(Math.max(...own.px.map((k, o) => Math.abs(k - laid.px[o])))).toBeLessThan(5)
})

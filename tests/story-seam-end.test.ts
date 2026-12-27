import { expect, test } from 'bun:test'
import { TORCH } from '../src/story/hands/hands.constants'
import { Seam, toward } from '../src/story/hands/weld/seam'

/* Seconds until a flame that runs by itself has closed the whole seam. */
function closes(shape: number, from: number): number {
  const seam = new Seam('fins', { kind: 'iron', shape, id: -1 })
  let at = seam.way[from]
  let s = 0
  for (; s < 5 && seam.left > 0; s += 1 / 60) {
    at = toward(at, seam.start(at.x, at.y), TORCH.own / 60)
    seam.melt(at.x, at.y, TORCH.melt)
  }
  return s
}

test('wherever it begins, the flame closes the whole of a seam by itself in about a second and a half', () => {
  const lasts = [0, 1, 2, 3].flatMap((shape) => new Seam('fins', { kind: 'iron', shape, id: -1 }).way.map((_, q) => closes(shape, q)))
  expect(lasts.length).toBeGreaterThan(100)
  expect(Math.min(...lasts)).toBeGreaterThan(0.8)
  expect(Math.max(...lasts)).toBeLessThan(2.2)
})

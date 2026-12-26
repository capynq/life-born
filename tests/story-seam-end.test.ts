import { expect, test } from 'bun:test'
import { TORCH } from '../src/story/hands/hands.constants'
import { Seam } from '../src/story/hands/weld/seam'

const STEP = TORCH.push / 60
const EIGHTH = Math.PI / 4

/* All of a seam is closed but one place; the flame is `from`, and the keys nearest to the way there are held. */
function closes(shape: number, gap: number, from: number): boolean {
  const seam = new Seam('fins', { kind: 'iron', shape, id: -1 })
  const last = seam.way[gap]
  seam.way.forEach((k, q) => q !== gap && seam.melt(k.x, k.y, 0))
  let at = seam.way[from]
  for (let k = 0; k < 240; k++) {
    if (Math.hypot(last.x - at.x, last.y - at.y) <= TORCH.melt) {
      return true
    }
    const a = Math.round(Math.atan2(last.y - at.y, last.x - at.x) / EIGHTH) * EIGHTH
    at = seam.along(at, Math.cos(a), Math.sin(a), STEP)
  }
  return false
}

test('the last open place of a seam is reached from near it by the key that points there', () => {
  let tried = 0
  const never: string[] = []
  for (let shape = 0; shape < 4; shape++) {
    const { way } = new Seam('fins', { kind: 'iron', shape, id: -1 })
    way.forEach((last, gap) => way.forEach((from, q) => {
      if (Math.hypot(last.x - from.x, last.y - from.y) < TORCH.snap) {
        tried++
        if (!closes(shape, gap, q)) {
          never.push(`${shape}:${gap}<${q}`)
        }
      }
    }))
  }
  expect(tried).toBeGreaterThan(500)
  expect(never).toEqual([])
})

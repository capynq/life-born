import { expect, test } from 'bun:test'
import { FORE } from '../src/story/land/ground/ground.constants'
import { HOLLOW } from '../src/story/river/river.constants'
import { Brush } from '../src/story/river/run/brush'
import { Soak } from '../src/story/river/run/soak'
import { Tarn } from '../src/story/river/run/tarn'
import { bake, groundWhere, wild } from './helpers/storyRiver'

const MOST = 2
const STEPS = 13 * 30

/* What the worst step costs: the same steps five times over, and the quickest of each is what it costs. */
function worst(begin: () => () => void): number {
  const least = new Float64Array(STEPS).fill(Infinity)
  for (let n = 0; n < 5; n++) {
    const step = begin()
    for (let k = 0; k < STEPS; k++) {
      const from = performance.now()
      step()
      least[k] = Math.min(least[k], performance.now() - from)
    }
  }
  return least.reduce((a, b) => Math.max(a, b), 0)
}

test('a lake that runs out costs less than 2 ms in each of its steps', () => {
  const g = bake(groundWhere(6666, (k) => k.lake !== undefined && !k.lake.ice))
  const ms = worst(() => {
    const { rivers, opens } = wild(structuredClone(g))
    opens()
    return () => rivers.step(1 / 30, [], null)
  })
  console.log(`worst step of a lake running out: ${ms.toFixed(2)} ms`)
  expect(ms).toBeLessThan(MOST)
})

test('nor does one three times as large as any that is dug, as its surface sinks', () => {
  const g = bake(7277)
  const mid = { col: 700, row: 360 }
  const [r, deep, level] = [58, 14, 40]
  for (let row = mid.row - r; row <= mid.row + r; row++) {
    for (let col = mid.col - r * 1.5; col <= mid.col + r * 1.5; col++) {
      const o = row * g.w + col
      g.floor[o] = Math.round(level - deep + (deep + 3) * Math.min(1.5, Math.hypot(col - mid.col, (row - mid.row) / FORE) / r))
      g.wet[o] = 0
    }
  }
  let cells = 0
  const ms = worst(() => {
    const brush = new Brush(structuredClone(g))
    const tarn = new Tarn(brush, new Soak(brush), { ...mid, level, mouth: { col: mid.col + r, row: mid.row } })
    cells = tarn.cells.length
    return () => void tarn.drains(1 / 30, [], () => undefined)
  })
  console.log(`worst step of a lake of ${cells} cells: ${ms.toFixed(2)} ms`)
  expect(cells).toBeGreaterThan(HOLLOW.most * 0.4)
  expect(ms).toBeLessThan(MOST)
})

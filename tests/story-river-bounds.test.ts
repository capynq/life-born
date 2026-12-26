import { expect, test } from 'bun:test'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { Brush } from '../src/story/river/run/brush'
import { hollowAt } from '../src/story/river/run/shore'
import { Soak } from '../src/story/river/run/soak'
import { Tarn } from '../src/story/river/run/tarn'
import { greenPrep } from './helpers/storyGround'

/* Without an end to its search this one would hang, on the page as here. */
test('a lake of one cell runs out and comes to its end', () => {
  const g = bakeGround({ prep: greenPrep, cell: 7277, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE })
  const at = { col: 700, row: 360 }
  const o = at.row * g.w + at.col
  const low = g.floor[o]
  for (let j = -3; j <= 3; j++) {
    g.floor.fill(low + 30, o + j * g.w - 3, o + j * g.w + 4)
    g.wet.fill(0, o + j * g.w - 3, o + j * g.w + 4)
  }
  g.floor[o] = low
  const brush = new Brush(g)
  const tarn = new Tarn(brush, new Soak(brush), { ...at, level: low + 4, mouth: { col: 701, row: 360 } })
  for (let k = 0; k < 900; k++) {
    tarn.drains(1 / 30, [], () => undefined)
  }
  expect([tarn.done, tarn.cells.length, tarn.stands >= low]).toEqual([true, 1, true])
})

test('a hollow ends at the edge of the ground and does not go on at the other side', () => {
  const w = 40
  const rows = 12
  const floor = new Int16Array(w * rows).fill(20)
  for (let row = 2; row < 9; row++) {
    floor[row * w] = floor[row * w + 1] = floor[row * w + w - 1] = floor[row * w + w - 2] = 0
  }
  const cells = [...hollowAt({ w, rows, floor, wet: new Uint8Array(w * rows) }, 5 * w, 12)]
  expect(cells.length).toBe(14)
  expect(Math.max(...cells.map((o) => o % w))).toBe(1)
})

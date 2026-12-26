import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { deck } from '../src/story/paint/shipDeck'
import { newWear } from '../src/story/paint/shipWear'
import { SHIP } from '../src/story/land/land.constants'
import { paintLander } from '../src/story/land/view/ship/lander'

const SIZE = 160
const MID = SIZE / 2
const SKY = 0xffc86432

/* The cells she covers, seen from so far aslant; `strays` of them lie well off her deck. */
function covered(tilt: number, heading: number, len: number): { all: number; strays: number } {
  const p = new Screen()
  p.size(SIZE, SIZE, false)
  p.px32.fill(SKY)
  paintLander(p, { x: MID, y: MID, z: 0, heading, bank: 0, len, tilt, legs: 0, sun: { x: 0.4, y: 0.3, z: 0.8 }, door: 0, heat: 0, tip: 0, moss: 0, home: 1 }, newWear(), 0)
  const [c, n] = [Math.cos(heading), Math.sin(heading)]
  const onDeck = (x: number, y: number): boolean => deck(((x * c + y * n) * 2) / len, ((-x * n + y * c) * 2) / len)
  let [all, strays] = [0, 0]
  p.px32.forEach((v, o) => {
    if (v !== SKY) {
      const [x, y] = [(o % SIZE) - MID, Math.floor(o / SIZE) - MID]
      const near = [-2, -1, 0, 1, 2].some((j) => [-2, -1, 0, 1, 2].some((i) => onDeck(x + i, y + j)))
      all++
      strays += near ? 0 : 1
    }
  })
  return { all, strays }
}

describe('her on the way down, still seen from straight above', () => {
  test('is her own shape and no dark square, whichever way she turns', () => {
    for (const len of [17, 26, SHIP.len]) {
      for (let heading = -3; heading < 3; heading += 0.7) {
        const { all, strays } = covered(0, heading, len)
        expect(all).toBeGreaterThan(len * 3)
        expect(strays / all).toBeLessThan(0.05)
      }
    }
  })

  test('covers no more flat than when she begins to lean', () => {
    const [flat, leans] = [covered(0, 0.6, 26), covered(0.02, 0.6, 26)]
    expect(flat.all / leans.all).toBeGreaterThan(0.85)
    expect(flat.all / leans.all).toBeLessThan(1.15)
  })
})

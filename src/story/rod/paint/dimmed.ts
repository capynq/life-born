import { clamp } from '../../base/math'
import { givesOf, mixes, signedOf } from '../../base/mixes'
import type { Screen } from '../../base/screen'
import type { Cell } from '../../land/here'
import type { Shade } from '../../land/near/ground/dims'
import { SKY } from '../storm/storm.constants'
import { CLOUDS } from './paint.constants'

/* Half its width and height, a little less than what the cloud is over. */
const RX = 138
const RY = 74
const WIDE = RX * 2
const HIGH = RY * 2
/* How dark it is at each cell, in steps too small to be seen, and what a point of the land becomes at each. */
const STEPS = Uint8Array.from({ length: WIDE * HIGH }, (_, o) => {
  const [i, j] = [(o % WIDE) + 0.5, Math.floor(o / WIDE) + 0.5]
  return Math.round((256 * CLOUDS.dims * clamp((1 - Math.hypot(i / RX - 1, j / RY - 1)) * 2.2)) / CLOUDS.step)
})
const GIVES = Array.from({ length: Math.max(...STEPS) + 1 }, (_, k) => givesOf(SKY.deep, k * CLOUDS.step))

/* A cloud over a place, and how much of it has drawn together. */
export interface Clouded extends Cell {
  whole: number
}

/* The shade of the cloud as the ground is laid with it. */
export class CloudShade implements Shade {
  readonly gives = GIVES
  private all: readonly Clouded[] = []

  /* Of those over these places; where two meet the darker one is seen. */
  under(all: readonly Clouded[]): this {
    this.all = all
    return this
  }

  row(row: number, c0: number, c1: number, out: Uint8Array): void {
    out.fill(0, 0, c1 - c0)
    for (const at of this.all) {
      const left = Math.round(at.col) - RX
      const j = row - Math.round(at.row) + RY
      const end = j >= 0 && j < HIGH ? Math.min(c1, left + WIDE) : -Infinity
      for (let col = Math.max(c0, left), o = j * WIDE - left; col < end; col++) {
        out[col - c0] = Math.max(out[col - c0], Math.round(STEPS[o + col] * at.whole))
      }
    }
  }
}

/* The same laid over a picture about (x, y), where the ground is seen from afar and a cell is a point. */
export function dimmed(p: Screen, x: number, y: number, whole: number): void {
  const { w, h } = p
  const px = signedOf(p)
  const [left, top] = [Math.round(x) - RX, Math.round(y) - RY]
  const end = Math.min(w, left + WIDE)
  for (let j = Math.max(0, top); j < Math.min(h, top + HIGH); j++) {
    const row = (j - top) * WIDE - left
    for (let from = Math.max(0, left), i = from; from < end; from = i) {
      const step = STEPS[row + from]
      while (i < end && STEPS[row + i] === step) {
        i++
      }
      if (step > 0) {
        mixes(px, j * w + from, j * w + i, GIVES[Math.round(step * whole)])
      }
    }
  }
}

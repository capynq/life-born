import { clamp, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { rowsAt } from '../../hints/keycap'
import { PICTURES } from '../../dash/answer/answer.constants'
import { jagged, put, soft } from './shape'

/* One of the two pictures of a thought, in cells. */
export const STAGE = { w: 44, h: 36 } as const

const GAP = 13
const HALF = { w: STAGE.w + GAP / 2, h: STAGE.h / 2 } as const
/* The rounds the cloud is made of, from its middle: they stand out behind the corners of the pictures. */
const PUFFS = [[-38, -13, 13], [-17, -18, 12], [5, -19, 13], [27, -17, 12], [42, -10, 12], [47, 6, 11], [36, 15, 12], [14, 18, 12], [-9, 18, 13], [-31, 16, 12], [-47, 5, 12], [-46, -5, 11]] as const
/* The small rounds that lead to him: how far on their way, and how large. */
const BUBBLES = [[0.3, 3.4], [0.6, 2.3], [0.86, 1.4]] as const
export const CLOUD = { w: HALF.w + 9, h: HALF.h + 13 } as const

/* A picture with round corners. */
export function lay(p: Screen, { px, px32, w, h }: Screen, x0: number, y0: number, a: number): void {
  if (a <= 0) {
    return
  }
  const [X, Y] = [Math.floor(x0), Math.floor(y0)]
  const inside = X >= 0 && Y >= 0 && X + w <= p.w && Y + h <= p.h
  for (let j = 0; j < h; j++) {
    const d = 5 - Math.min(j, h - 1 - j, 5)
    const cut = Math.ceil(5 - Math.sqrt(25 - d * d))
    if (a >= 1 && inside) {
      p.px32.set(px32.subarray(j * w + cut, (j + 1) * w - cut), (Y + j) * p.w + X + cut)
      continue
    }
    for (let i = cut; i < w - cut; i++) {
      const o = (j * w + i) * 4
      p.set(x0 + i, y0 + j, px[o], px[o + 1], px[o + 2], a)
    }
  }
}

/* What he thinks of: two pictures in a soft cloud with a pale rim, its middle at `at`, and small rounds that lead to `him`. It swells up and shrinks with `a`, as its rounds would show through each other if it paled; `more`: how far the second one has come. What can not wait comes with teeth instead, `hard`. */
export function paintCloud(p: Screen, [goal, gain]: readonly [Screen, Screen], at: { x: number; y: number }, him: { x: number; y: number }, a: number, more = 1, hard = false): void {
  if (a < 0.05) {
    return
  }
  const [x, y] = [Math.round(at.x), Math.round(at.y)]
  const from = { x: x + clamp(him.x - x, -30, 30), y: y + Math.sign(him.y - y) * (CLOUD.h - 5) }
  const small = BUBBLES.map(([k, r]) => [from.x - x + (him.x - from.x) * k, from.y - y + (him.y - from.y) * k, r * a] as const)
  if (hard) {
    jagged(small, a)
  } else {
    soft([...PUFFS.map(([i, j, r]) => [i * a, j * a, r * a] as const), ...small], Math.round(46 * a), Math.round(16 * a))
  }
  put(p, x, y, hard ? 'jagged' : 'soft')
  const clear = smooth(0.7, 1, a)
  lay(p, goal, x - HALF.w + 0.5, y - HALF.h, clear)
  lay(p, gain, x + GAP / 2 + 0.5, y - HALF.h, clear * more)
  const { rows: arrow, c } = PICTURES.from
  rowsAt(p, arrow.map((row) => [...row].reverse().join('')), x - 3, y - 3, c, clear * more)
}

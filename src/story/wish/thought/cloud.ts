import { clamp, packed, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { INK } from '../../hints/hints.constants'
import { PAPER } from '../../hints/film/film.constants'
import { rowsAt } from '../../hints/keycap'
import { PICTURES } from '../../dash/answer/answer.constants'

/* One of the two pictures of a thought, in cells. */
export const STAGE = { w: 44, h: 36 } as const

const GAP = 13
const HALF = { w: STAGE.w + GAP / 2, h: STAGE.h / 2 } as const
const RIM: RGB = [206, 216, 246]
/* The rounds the cloud is made of, from its middle: they stand out behind the corners of the pictures. */
const PUFFS = [[-38, -13, 13], [-17, -18, 12], [5, -19, 13], [27, -17, 12], [42, -10, 12], [47, 6, 11], [36, 15, 12], [14, 18, 12], [-9, 18, 13], [-31, 16, 12], [-47, 5, 12], [-46, -5, 11]] as const
/* The small rounds that lead to him: how far on their way, and how large. */
const BUBBLES = [[0.3, 3.4], [0.6, 2.3], [0.86, 1.4]] as const
export const CLOUD = { w: HALF.w + 9, h: HALF.h + 13 } as const

/* The cloud and its small rounds as one shape, so that no cell of it is painted twice: which of its colours lies there. */
const FIELD = { w: 160, h: 132 } as const
const field = new Uint8Array(FIELD.w * FIELD.h)
/* The rows of it that hold anything. */
const rows = { from: 0, to: 0 }
const WIDE = [1.6, 0.8, 0] as const
const SHADE = 0.5
const PAINTS = [0, 0, packed(...RIM), packed(...PAPER)] as const

/* Each round row by row, the wide and dark first and the paper last. */
function shape(rounds: readonly (readonly [number, number, number])[], w: number, h: number): void {
  const [mx, my] = [FIELD.w / 2, FIELD.h / 2]
  field.fill(0)
  rows.from = Math.max(0, Math.floor(my + Math.min(-h, ...rounds.map(([, j, r]) => j - r - 3))))
  rows.to = Math.min(FIELD.h, Math.ceil(my + Math.max(h, ...rounds.map(([, j, r]) => j + r + 3))) + 1)
  WIDE.forEach((wide, n) => {
    for (const [i, j, r] of rounds) {
      const [x, y, R] = [mx + Math.round(i), my + Math.round(j), r + wide]
      for (let k = Math.max(-y, Math.ceil(-R)); k <= R && y + k < FIELD.h; k++) {
        const half = Math.floor(Math.sqrt(Math.max(0, R * R + 0.4 - k * k)))
        const row = (y + k) * FIELD.w
        field.fill(n + 1, row + Math.max(0, x - half), row + Math.min(FIELD.w, x + half + 1))
      }
    }
  })
  for (let j = -h; j <= h; j++) {
    field.fill(WIDE.length, (my + j) * FIELD.w + mx - w, (my + j) * FIELD.w + mx + w + 1)
  }
}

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

/* What he thinks of: two pictures in a soft cloud with a pale rim, its middle at `at`, and small rounds that lead to `him`. It swells up and shrinks with `a`, as its rounds would show through each other if it paled; `more`: how far the second one has come. */
export function paintCloud(p: Screen, [goal, gain]: readonly [Screen, Screen], at: { x: number; y: number }, him: { x: number; y: number }, a: number, more = 1): void {
  if (a < 0.05) {
    return
  }
  const [x, y] = [Math.round(at.x), Math.round(at.y)]
  const from = { x: x + clamp(him.x - x, -30, 30), y: y + Math.sign(him.y - y) * (CLOUD.h - 5) }
  const small = BUBBLES.map(([k, r]) => [from.x - x + (him.x - from.x) * k, from.y - y + (him.y - from.y) * k, r * a] as const)
  shape([...PUFFS.map(([i, j, r]) => [i * a, j * a, r * a] as const), ...small], Math.round(46 * a), Math.round(16 * a))
  const [left, top] = [x - FIELD.w / 2, y - FIELD.h / 2]
  for (let j = rows.from, o = j * FIELD.w; j < rows.to; j++) {
    for (let i = 0; i < FIELD.w; i++, o++) {
      const n = field[o]
      if (n === 1) {
        p.ink(left + i, top + j, INK.dark, SHADE)
      } else if (n > 1 && left + i >= 0 && left + i < p.w && top + j >= 0 && top + j < p.h) {
        p.px32[(top + j) * p.w + left + i] = PAINTS[n]
      }
    }
  }
  const clear = smooth(0.7, 1, a)
  lay(p, goal, x - HALF.w + 0.5, y - HALF.h, clear)
  lay(p, gain, x + GAP / 2 + 0.5, y - HALF.h, clear * more)
  const { rows: arrow, c } = PICTURES.from
  rowsAt(p, arrow.map((row) => [...row].reverse().join('')), x - 3, y - 3, c, clear * more)
}

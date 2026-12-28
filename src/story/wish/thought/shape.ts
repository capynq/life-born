import { packed, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { PAPER } from '../../hints/film/film.constants'
import { INK } from '../../hints/hints.constants'

/* A round of it, or a shard: from its middle, and how large. */
export type Round = readonly [number, number, number]

/* The cloud and what leads to him as one shape, so that no cell of it is painted twice: which of its colours lies there. */
const FIELD = { w: 160, h: 132 } as const
const [MX, MY] = [FIELD.w / 2, FIELD.h / 2]
const field = new Uint8Array(FIELD.w * FIELD.h)
/* The rows of it that hold anything. */
const rows = { from: 0, to: 0 }
/* Its dark, its rim and its paper, one within the other. */
const WIDE = [1.6, 0.8, 0] as const
const SHADE = 0.5

const PALE: RGB = [206, 216, 246]
export const HOT: RGB = [255, 126, 84]
/* Its edge goes in and out: how far each side stands off, how deep its teeth are, and how far it is from one to the next. */
const TEETH = { w: 50, h: 21, deep: { w: 8, h: 7 }, apart: { w: 9, h: 11 } } as const
const wide = new Float32Array(FIELD.h)
const high = new Float32Array(FIELD.w)

const paints = (rim: RGB) => [0, 0, packed(...rim), packed(...PAPER)] as const
const PAINTS = { soft: paints(PALE), jagged: paints(HOT) } as const

function begin(h: number, rounds: readonly Round[]): void {
  field.fill(0)
  rows.from = Math.max(0, Math.floor(MY + Math.min(-h, ...rounds.map(([, j, r]) => j - r - 3))))
  rows.to = Math.min(FIELD.h, Math.ceil(MY + Math.max(h, ...rounds.map(([, j, r]) => j + r + 3))) + 1)
}

/* Each round row by row; a `shard` is pointed. */
function lays(n: number, [i, j, r]: Round, shard: boolean): void {
  const [x, y, R] = [MX + Math.round(i), MY + Math.round(j), r + WIDE[n]]
  for (let k = Math.max(-y, Math.ceil(-R)); k <= R && y + k < FIELD.h; k++) {
    const half = Math.floor(shard ? R - Math.abs(k) : Math.sqrt(Math.max(0, R * R + 0.4 - k * k)))
    const row = (y + k) * FIELD.w
    field.fill(n + 1, row + Math.max(0, x - half), row + Math.min(FIELD.w, x + half + 1))
  }
}

/* Out of rounds, the wide and dark first and the paper last. */
export function soft(rounds: readonly Round[], w: number, h: number): void {
  begin(h, rounds)
  WIDE.forEach((_, n) => rounds.forEach((k) => lays(n, k, false)))
  for (let j = -h; j <= h; j++) {
    field.fill(WIDE.length, (MY + j) * FIELD.w + MX - w, (MY + j) * FIELD.w + MX + w + 1)
  }
}

/* Up from 0 to 1 and down again, once in each length of 2. */
const tooth = (v: number): number => Math.abs((((v % 2) + 2) % 2) - 1)

/* With teeth all round, `a` of its size, its teeth `deep` of theirs. */
export function jagged(shards: readonly Round[], a: number, deep = 1): void {
  const reach = Math.ceil((TEETH.h + TEETH.deep.h * deep) * a + 3)
  begin(reach, shards)
  for (let j = 0; j < FIELD.h; j++) {
    wide[j] = (TEETH.w + TEETH.deep.w * deep * tooth((j - MY) / a / TEETH.apart.w)) * a
  }
  for (let i = 0; i < FIELD.w; i++) {
    high[i] = (TEETH.h + TEETH.deep.h * deep * tooth((i - MX) / a / TEETH.apart.h + 0.4)) * a
  }
  for (let j = MY - reach; j <= MY + reach; j++) {
    for (let i = 0; i < FIELD.w; i++) {
      const d = Math.max(Math.abs(i - MX) - wide[j], Math.abs(j - MY) - high[i])
      field[j * FIELD.w + i] = d <= 0 ? 3 : d <= 1.7 ? 2 : d <= 2.9 ? 1 : 0
    }
  }
  WIDE.forEach((_, n) => shards.forEach((k) => lays(n, k, true)))
}

/* The shape as it was laid last, its middle at x, y. */
export function put(p: Screen, x: number, y: number, kind: keyof typeof PAINTS, a = 1): void {
  const [left, top] = [x - MX, y - MY]
  const inks = PAINTS[kind]
  for (let j = rows.from, o = j * FIELD.w; j < rows.to; j++) {
    for (let i = 0; i < FIELD.w; i++, o++) {
      const n = field[o]
      if (n === 1) {
        p.ink(left + i, top + j, INK.dark, SHADE * a)
      } else if (n > 1 && a < 1) {
        p.ink(left + i, top + j, n === 2 ? (kind === 'soft' ? PALE : HOT) : PAPER, a)
      } else if (n > 1 && left + i >= 0 && left + i < p.w && top + j >= 0 && top + j < p.h) {
        p.px32[(top + j) * p.w + left + i] = inks[n]
      }
    }
  }
}

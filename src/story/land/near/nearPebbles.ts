import { MAT_AT } from '../../../render/closer/light/lut'
import { M } from '../../../render/closer/mats.constants'
import { clamp, hash, type RGB } from '../../base/math'
import type { Ground, Stone } from '../ground/ground'
import { FORE } from '../ground/ground.constants'
import type { Here } from '../here'
import type { NearScreen } from './nearScreen'

/* Larger ones have cells enough of their own. */
const SMALL = 2.5
/* A stone is so high for each cell of its half width, as it is laid in the ground. */
const HIGH = 0.95
const OVER = 0.75
const SHADE: RGB = [18, 14, 26]
const TONES = [0.46, 0.64, 0.86, 1.08] as const
const ROCKS: readonly number[] = [M.rockA, M.rockB, M.rockC]

const light = (c: number): number => (c & 255) + ((c >> 8) & 255) + ((c >> 16) & 255)

const inkOf = (g: Ground, o: number, k: number): RGB => [Math.min(255, (g.ink[o] & 255) * k), Math.min(255, ((g.ink[o] >> 8) & 255) * k), Math.min(255, ((g.ink[o] >> 16) & 255) * k)]

/* The cell of the ground's picture where a stone is lightest, or -1 where something else lies over it. */
function lightest(g: Ground, { col, row, r }: Stone, up: number): number {
  let best = -1
  for (let j = Math.max(0, Math.round(row - up - r * 2)); j <= Math.min(g.h - 1, row - up + r); j++) {
    for (let i = Math.max(0, col - 1); i <= Math.min(g.w - 1, col + 1); i++) {
      const o = j * g.w + i
      if (ROCKS.includes(g.tones[o] >> MAT_AT) && (best < 0 || light(g.ink[o]) > light(g.ink[best]))) {
        best = o
      }
    }
  }
  return best
}

/* One stone in three planes, each with its own grain, and its shadow at the foot. */
function pebble(p: NearScreen, x: number, y: number, { col, row, r }: Stone, inks: readonly RGB[]): void {
  const wide = r + OVER
  const tall = (r * (2 * FORE + HIGH)) / 2 + OVER
  const mid = y + 0.4 - (r * HIGH) / 2
  const own = hash(col, row)
  const lean = (own - 0.5) * 0.7
  const far = (i: number, j: number): number => {
    const d = Math.hypot(i, j)
    if (d < 0.75 || d > 1.2) {
      return d
    }
    const way = Math.atan2(j, i)
    return d * (1 + 0.07 * Math.sin(way * 3 + own * 9) + 0.05 * Math.sin(way * 5 + own * 23))
  }
  p.veil(x - wide - 1, mid, x + wide + 2, y + tall, SHADE, (u, v) => 0.5 * clamp((1.25 - Math.hypot((u - x - 0.5) / wide, (v - y - r * FORE * 0.6) / (tall * 0.6))) * 3))
  p.spread(x - wide - 1, mid - tall - 1, x + wide + 1, mid + tall + 1, 1, (u, v, grain) => {
    const [i, j] = [(u - x) / wide, (v - mid) / tall]
    const d = far(i, j)
    if (d > 1) {
      return null
    }
    const crown = j + 0.12 + Math.abs(i - lean) * 0.5
    const ridge = i - lean - j * 0.25
    const face = crown < 0 ? 2.6 : ridge < 0 ? 1.7 : 0.7
    const foot = j > 0.55 ? 0.7 : 0
    return inks[clamp(Math.round(face - foot - (d > 0.9 && j > -0.2 ? 0.8 : 0) + grain * 0.6), 0, 3)]
  })
}

/* The small stones of the ground are a few cells each: from near they are drawn anew where they lie. */
export function paintPebbles(p: NearScreen, here: Here, g: Ground): void {
  for (const k of g.stones) {
    if (k.r > SMALL) {
      continue
    }
    const [x, y] = [here.x(k.col), here.y(k.row, k.col)]
    if (x < -4 || y < -4 || x > p.w + 4 || y > p.h + 6 || here.hides(x, y, k.row)) {
      continue
    }
    const o = lightest(g, k, here.height(k.col, k.row))
    if (o >= 0) {
      pebble(p, x, y, k, TONES.map((v) => inkOf(g, o, v)))
    }
  }
}

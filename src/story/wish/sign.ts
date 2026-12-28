import { smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { WARM } from '../hints/film/film.constants'
import { rowsAt } from '../hints/keycap'
import { DONE } from '../scan/scan.constants'
import { lay, STAGE } from './thought/cloud'
import { HOT, jagged, put } from './thought/shape'

const TIP = ['#...', '##..', '###.', '####', '###.', '##..', '#...']
const TIP_C: RGB = [255, 220, 120]
/* Between the two pictures, how round their corners are, and how strong their rims. */
const TILE = { apart: 9, round: 6, rim: [150, 162, 204] as RGB, a: 0.75 } as const
const TICK = { dim: 0.45, in: 5, r: 7, back: [14, 18, 34] as RGB } as const
const MARK = { step: 5, down: 23, r: 1.2, off: [92, 100, 128] as RGB } as const
/* So far up and down from its middle anything of it is painted, with its light. */
export const SIGN = { high: 42 } as const

export interface Shown {
  x: number
  y: number
  a: number
  /* How many small marks stand under it, and how many are not lit yet. */
  marks: { all: number; left: number } | null
  /* It came true: 0 to 1, and over. */
  glad: number
  pics: readonly [Screen, Screen]
  /* It can not wait: its edge has teeth. */
  hard: boolean
  /* The first of the two is done. */
  half: boolean
  calm: boolean
}

/* When its two pictures begin to fold together and when they are a star, in shares of its joy; the star, how large. */
const FOLDS = { from: 0.42, to: 0.68, star: 9 } as const
const TEETH = 0.55

/* How far its rounded corner cuts into the row `j` of a frame. */
const cutOf = (j: number): number => {
  const { round } = TILE
  const d = round - Math.min(j + 1, STAGE.h - j, round)
  return Math.ceil(round - Math.sqrt(round * round - d * d))
}

function tile(p: Screen, pic: Screen, x0: number, y0: number, rim: RGB, a: number): void {
  for (let j = -1; j <= STAGE.h; j++) {
    for (let i = cutOf(j) - 1; i <= STAGE.w - cutOf(j); i++) {
      p.ink(x0 + i, y0 + j, rim, a * TILE.a)
    }
  }
  lay(p, pic, x0, y0, a)
}

/* A picture pressed together about its middle, `k` of its size. */
function pressed(p: Screen, { px, w, h }: Screen, x: number, y: number, k: number, a: number): void {
  const [W, H] = [Math.max(1, Math.round((w * k) / 2)), Math.max(1, Math.round((h * k) / 2))]
  for (let j = -H; j <= H; j++) {
    for (let i = -W; i <= W; i++) {
      const o = (Math.min(h - 1, Math.floor(((j + H) / (2 * H + 1)) * h)) * w + Math.min(w - 1, Math.floor(((i + W) / (2 * W + 1)) * w))) * 4
      p.set(x + i, y + j, px[o], px[o + 1], px[o + 2], a)
    }
  }
}

/* What it leaves: a star with four long rays, which goes out. */
function star(p: Screen, x: number, y: number, much: number): void {
  const r = FOLDS.star * much
  p.glow(x, y, 14 + 16 * much, WARM, 0.8 * much, 6)
  for (let k = -Math.ceil(r); k <= r; k++) {
    const a = 1 - Math.abs(k) / (r + 1)
    for (const [i, j] of [[k, 0], [0, k], [Math.trunc(k / 2.4), Math.trunc(k / 2.4)], [Math.trunc(k / 2.4), -Math.trunc(k / 2.4)]] as const) {
      p.ink(x + i, y + j, Math.abs(k) < r * 0.4 ? [255, 255, 240] : WARM, a)
    }
  }
}

/* The wish that waits beneath another: the same two pictures, dim. */
export function paintUnder(p: Screen, [goal, gain]: Shown['pics'], x: number, y: number, a: number): void {
  const top = Math.round(y - STAGE.h / 2)
  tile(p, goal, Math.round(x - TILE.apart / 2) - STAGE.w, top, TILE.rim, a)
  tile(p, gain, Math.round(x + TILE.apart / 2), top, TILE.rim, a)
}

/* What is done steps back, with a small hook on its corner. */
function ticked(p: Screen, pic: Screen, x0: number, y0: number, a: number): void {
  tile(p, pic, x0, y0, TILE.rim, a * TICK.dim)
  const [x, y] = [x0 + STAGE.w - TICK.in, y0 + STAGE.h - TICK.in]
  p.disc(x, y, TICK.r, TICK.back, a)
  rowsAt(p, DONE.rows, x - 4, y - 3, DONE.c, a)
}

/* What he goes for and what it will do, side by side and still. When it came true they fold into a star. */
export function paintSign(p: Screen, { x, y, a, marks, glad, pics: [goal, gain], hard, half, calm }: Shown): void {
  const top = Math.round(y - STAGE.h / 2)
  const right = Math.round(x + TILE.apart / 2)
  const left = Math.round(x - TILE.apart / 2) - STAGE.w
  const fold = calm ? (glad > FOLDS.to ? 1 : 0) : smooth(FOLDS.from, FOLDS.to, glad)
  if (fold >= 1) {
    star(p, x, y, calm ? a : a * smooth(1, 0.8, glad))
    return
  }
  if (glad > 0) {
    p.glow(right + STAGE.w / 2 * (1 - fold), y, 24 + glad * 18, WARM, a * smooth(1, 0.3, glad), 6)
  }
  if (fold > 0) {
    const [k, off] = [1 - fold, (STAGE.w + TILE.apart) / 2]
    pressed(p, goal, Math.round(x - off * k), y, k, a)
    pressed(p, gain, Math.round(x + off * k), y, k, a)
    p.glow(x, y, 8 + 14 * fold, WARM, a * fold, 6)
    return
  }
  if (hard) {
    jagged([], 1, TEETH)
    put(p, x, y, 'jagged', a)
  }
  const next = hard ? HOT : TIP_C
  if (half) {
    ticked(p, goal, left, top, a)
  } else {
    tile(p, goal, left, top, next, a)
  }
  tile(p, gain, right, top, glad > 0 ? WARM : half ? next : TILE.rim, a)
  rowsAt(p, TIP, Math.round(x - 2), Math.round(y - 3), TIP_C, a)
  if (marks === null) {
    return
  }
  for (let k = 0; k < marks.all; k++) {
    p.disc(Math.round(x + (k - (marks.all - 1) / 2) * MARK.step), y + MARK.down, MARK.r, k < marks.all - marks.left ? WARM : MARK.off, a)
  }
}

import { clamp, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { rowsAt } from '../../hints/keycap'
import { SILL } from '../dash.constants'
import { ANSWER, PICTURES, type Picture } from './answer.constants'
import type { Mark } from './marks'

const DARK = [6, 8, 16] as const
const EDGE = 12
const LIT = [255, 214, 130] as const
const RING = { least: 9, most: 240, over: 5 } as const

export function picture(p: Screen, k: Picture, x: number, y: number, a: number): void {
  const { rows, c } = PICTURES[k]
  rowsAt(p, rows, x + 1, y + 1, DARK, a * 0.85)
  rowsAt(p, rows, x, y, c, a)
}

/* A small picture by the world that can help. */
export function paintMarks(p: Screen, marks: readonly Mark[]): void {
  for (const { x, y, picture: k } of marks) {
    const { rows } = PICTURES[k]
    const w = rows[0].length
    const inward = x < EDGE * 2 ? 12 : x > p.w - EDGE * 2 ? -12 - w : -w / 2
    const up = y < EDGE * 2 ? 12 : Math.abs(inward) > w ? -rows.length / 2 : -rows.length - 9
    picture(p, k, Math.round(clamp(x + inward, 4, p.w - w - 4)), Math.round(clamp(y + up, 26, p.h - SILL.high - rows.length)), ANSWER.mark)
  }
}

/* So wide a ring goes round a thing of that size. */
export const ringFor = (r: number): number => clamp(r + RING.over, RING.least, RING.most)

/* What helps the gauge that is asked about is lit where it is: a calm ring goes round it. `bold`: twice as wide, with a dark edge, for one that lies on sand or snow. */
export function paintLit(p: Screen, marks: readonly Pick<Mark, 'x' | 'y' | 'r'>[], t: number, a: number, bold = false): void {
  for (const { x, y, r } of marks) {
    const wide = ringFor(r)
    const cy = r > 0 ? y + r : y
    p.glow(x, cy, wide * 1.5, LIT, a * (0.22 + 0.08 * Math.sin(t * 2)), 5)
    if (bold) {
      for (const off of [-1.4, 0, 1, 2.4]) {
        dots(p, x, cy, wide + off, t, off < 0 || off > 2 ? DARK : LIT, a)
      }
    } else {
      dots(p, x, cy, wide, t, LIT, a)
    }
  }
}

function dots(p: Screen, x: number, y: number, r: number, t: number, c: RGB, a: number): void {
  const n = Math.ceil(r * 6.3)
  for (let k = 0; k < n; k++) {
    const turn = k / n
    if ((turn * 8) % 1 < 0.6) {
      const b = turn * TAU + t * 0.3
      p.ink(Math.round(x + Math.cos(b) * r), Math.round(y + Math.sin(b) * r), c, a)
    }
  }
}

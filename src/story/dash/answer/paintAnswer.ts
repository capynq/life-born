import { clamp, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { rowsAt } from '../../hints/keycap'
import { PLACES, SILL } from '../dash.constants'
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

/* What helps the gauge that is asked about is lit where it is: a calm ring goes round it. */
export function paintLit(p: Screen, marks: readonly Pick<Mark, 'x' | 'y' | 'r'>[], t: number, a: number): void {
  for (const { x, y, r } of marks) {
    const wide = clamp(r + RING.over, RING.least, RING.most)
    const cy = r > 0 ? y + r : y
    p.glow(x, cy, wide * 1.5, LIT, a * (0.22 + 0.08 * Math.sin(t * 2)), 5)
    const dots = Math.ceil(wide * 5)
    for (let k = 0; k < dots; k++) {
      const turn = k / dots
      if ((turn * 8) % 1 < 0.6) {
        const b = turn * TAU + t * 0.3
        p.ink(Math.round(x + Math.cos(b) * wide), Math.round(cy + Math.sin(b) * wide), LIT, a)
      }
    }
  }
}

/* The gauge that speaks by itself stands in a light that swells once and sinks. */
export function paintStir(p: Screen, of: keyof typeof PLACES, a: number): void {
  p.glow(Math.round(p.w / 2) + PLACES[of], p.h - SILL.high + SILL.row, SILL.r * 2.4, [255, 214, 130], a * 0.4, 6)
}

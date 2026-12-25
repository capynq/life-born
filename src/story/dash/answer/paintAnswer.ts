import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintBack } from '../../hints/paintHints'
import { rowsAt } from '../../hints/keycap'
import type { Letters } from '../../scan/letters'
import { PLACES, SILL } from '../dash.constants'
import { ANSWER, PICTURES, type Picture } from './answer.constants'
import type { Answer } from './answers'
import type { Mark } from './marks'

const DARK = [6, 8, 16] as const
const WORD = [232, 238, 255] as const
const EDGE = 12
const wide = (k: Picture): number => PICTURES[k].rows[0].length

function picture(p: Screen, k: Picture, x: number, y: number, a: number): void {
  const { rows, c } = PICTURES[k]
  rowsAt(p, rows, x + 1, y + 1, DARK, a * 0.85)
  rowsAt(p, rows, x, y, c, a)
}

/* Over its gauge: little pictures on one line, its name under them. */
export function paintAnswer(p: Screen, letters: Letters, { of, word, pictures }: Answer, a: number): void {
  const x = Math.round(p.w / 2) + PLACES[of]
  const y = p.h - ANSWER.over
  const all = pictures.reduce((sum, k) => sum + wide(k) + ANSWER.gap, -ANSWER.gap)
  const half = Math.max(all, letters.wide(word)) / 2
  const high = pictures.length === 0 ? 0 : 14
  paintBack(p, x, y - high / 2 - 5, half + 11, high / 2 + 14, a)
  letters.paint(p, word, x - letters.wide(word) / 2, y - 9, WORD, clamp(a * 1.6 - 0.4))
  let at = Math.round(x - all / 2)
  for (const k of pictures) {
    picture(p, k, at, y - high - 4 - Math.round(PICTURES[k].rows.length / 2), a)
    at += wide(k) + ANSWER.gap
  }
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

/* The gauge that speaks by itself stands in a light that swells once and sinks. */
export function paintStir(p: Screen, of: keyof typeof PLACES, a: number): void {
  p.glow(Math.round(p.w / 2) + PLACES[of], p.h - SILL.high + SILL.row, SILL.r * 2.4, [255, 214, 130], a * 0.4, 6)
}

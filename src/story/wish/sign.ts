import { smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { WARM } from '../hints/film/film.constants'
import { rowsAt } from '../hints/keycap'
import { lay, STAGE } from './thought/cloud'

const TIP = ['#...', '##..', '###.', '####', '###.', '##..', '#...']
const TIP_C: RGB = [255, 220, 120]
/* Between the two pictures, how round their corners are, and how strong their rims. */
const TILE = { apart: 9, round: 6, rim: [150, 162, 204] as RGB, a: 0.75 } as const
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
}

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

/* What he goes for and what it will do, side by side and still. */
export function paintSign(p: Screen, { x, y, a, marks, glad, pics: [goal, gain] }: Shown): void {
  const top = Math.round(y - STAGE.h / 2)
  const right = Math.round(x + TILE.apart / 2)
  if (glad > 0 && glad < 1) {
    p.glow(right + STAGE.w / 2, y, 24 + glad * 18, WARM, a * smooth(1, 0.3, glad), 6)
  }
  tile(p, goal, Math.round(x - TILE.apart / 2) - STAGE.w, top, TIP_C, a)
  tile(p, gain, right, top, glad > 0 ? WARM : TILE.rim, a)
  rowsAt(p, TIP, Math.round(x - 2), Math.round(y - 3), TIP_C, a)
  if (marks === null) {
    return
  }
  for (let k = 0; k < marks.all; k++) {
    p.disc(Math.round(x + (k - (marks.all - 1) / 2) * MARK.step), y + MARK.down, MARK.r, k < marks.all - marks.left ? WARM : MARK.off, a)
  }
}

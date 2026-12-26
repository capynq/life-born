import { MAT_AT } from '../../../render/closer/light/lut'
import { M } from '../../../render/closer/mats.constants'
import type { Ground } from '../../land/ground/ground'
import type { Box } from './cut'

/* What a picture is made of. */
type Seen = Pick<Ground, 'w' | 'rows' | 'cell' | 'tones' | 'top'>

/* Nothing on the ground hides more rows behind it than so. */
const TALLEST = 90
/* The picture may still show a cell this much higher than it lies. */
const SPARE = 8

/* The tone of every cell of a column that is seen now, by its row. */
const known = new Int32Array(4096)

/* The picture of a piece of ground whose heights have changed: column by column from the nearest row back, as it was first taken. What is seen keeps its tone, what comes to light takes that of the ground before it. */
export function recast({ w, rows, cell, tones, top }: Seen, { left, right, from, to, deep }: Box, ink: (p: number, tone: number) => void): void {
  const h = Math.floor(cell.length / w)
  const first = Math.max(0, from - TALLEST)
  for (let col = left; col <= right && h > 0; col++) {
    let line = h
    for (let row = Math.min(rows - 1, to + TALLEST); row > to; row--) {
      line = Math.min(line, Math.max(0, row - top[row * w + col]))
    }
    known.fill(-1, first, to + 1)
    let high = h
    for (let row = first; row <= to; row++) {
      high = Math.min(high, row - top[row * w + col] - deep - SPARE)
    }
    for (let y = Math.max(0, high); y < line; y++) {
      const row = Math.floor(cell[y * w + col] / w)
      if (row >= first && row <= to && known[row] < 0) {
        known[row] = tones[y * w + col]
      }
    }
    let last = -1
    for (let row = to; row >= first && line > 0; row--) {
      const o = row * w + col
      const y = Math.max(0, row - top[o])
      const tone = known[row] < 0 ? last : known[row]
      for (let q = line - 1; q >= y; q--) {
        const p = q * w + col
        if (cell[p] !== o && tone >= 0) {
          cell[p] = o
          /* A flower lies on the top of its cell; the side that comes to light below it shows the ground before. */
          ink(p, q > y && tone >> MAT_AT === M.blossom && last >= 0 ? last : tone)
        }
      }
      last = tone
      line = Math.min(line, y)
    }
  }
}

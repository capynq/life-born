import { BAYER, blended } from '../../../base/math'
import { M } from '../../../../render/closer/mats.constants'
import { STREAM } from '../aboard.constants'
import type { Ages } from '../ages/ages'
import { COLDEST, ORDERS, PLACE, REACH, SHORE, WORD } from '../ages/ages.constants'
import type { Growth } from '../growth/growth'
import { AIRS, LEVEL_BITS, LOOK, SHEET_BITS, type InkTable } from './inkTable'
import type { Page } from './page'
import type { Stream } from './stream'
import type { Wheel } from './wheel'

const SHALLOW = M.shallow << 1
const LAID_BARE = M.wetSand << 1
/* The shore lies in a pale veil as wide as this, in steps of the way to the shoreline. */
const VEIL = 66
const BLOCK = STREAM.block

/* What moves over the pictures in this moment. */
export interface Moment {
  wheel: Wheel
  growth: Growth
  stream: Stream
  table: InkTable
  /* How far life has spread, in cells, and below which cold no snow lies (64: none anywhere). */
  reach: number
  /* How much of the world's own mats lies, 0 to 1. */
  mats: number
  snow: number
  /* How far the sea has come in at a column and at a row, in steps of the way to the shoreline. */
  tide: { col: Int16Array; row: Int16Array }
  /* How much of it is laid over what the page shows already, 0 to 256. */
  share: number
}

const offsets = new Uint32Array(ORDERS)
const looks = new Uint8Array(ORDERS)

/* Where in the tables each order of the wood is read now. */
function sort(a: Ages, growth: Growth): void {
  for (let q = 0; q < ORDERS; q++) {
    offsets[q] = Math.min(a.stages - 1, growth.stage[q]) * a.w * a.h
    looks[q] = growth.lives[q] === 1 ? LOOK.own : LOOK.bare
  }
}

const bandOf = (thick: number): number => (thick > STREAM.full ? 2 : thick > STREAM.half ? 1 : thick < STREAM.wisp ? 3 : 0)

/* One piece of a row, no longer than a block of the clouds: `c` is how thick they are at its first cell and `slope` how that changes. */
interface Piece {
  /* Its first cell, and how many it has. */
  o: number
  n: number
  c: number
  slope: number
  /* The air, where it is one for the whole piece; else -1. */
  air: number
  by: number
  col: number
  tide: number
}

const piece: Piece = { o: 0, n: 0, c: 0, slope: 0, air: 0, by: 0, col: 0, tide: 0 }

/* Lays the land of a sleep on its page: one word of light and stuff, one of time and tide, and a colour, for every cell. */
export function paintAges({ px, part: { c0: start, c1: end, r0, r1 }, turn, of }: Page, a: Ages, m: Moment): void {
  sort(a, m.growth)
  const last = Math.min(end, a.w)
  for (let row = r0; row < r1; row++) {
    const part = row % STREAM.rows
    if (a.cloudy && (part === 0 || row === r0)) {
      m.stream.lines(a.w, 0, row - part)
    }
    if ((turn >= 0 && row % of !== turn) || row >= a.h) {
      continue
    }
    const { up, low } = m.stream
    const share = part / STREAM.rows
    piece.by = (row & 3) << 2
    piece.tide = m.tide.row[row]
    for (let k = Math.floor(start / BLOCK); k * BLOCK < last; k++) {
      const col = Math.max(start, k * BLOCK)
      const c0 = a.cloudy ? up[k] + (low[k] - up[k]) * share : STREAM.clear
      const c1 = a.cloudy ? up[k + 1] + (low[k + 1] - up[k + 1]) * share : STREAM.clear
      piece.n = Math.min(last, (k + 1) * BLOCK) - col
      piece.col = col
      piece.o = row * a.w + col
      piece.slope = (c1 - c0) / BLOCK
      piece.c = c0 + piece.slope * (col - k * BLOCK)
      const least = bandOf(Math.min(c0, c1) - STREAM.grain / 2)
      piece.air = least === bandOf(Math.max(c0, c1) + STREAM.grain / 2) ? least : -1
      layPiece(px, a, m, piece)
    }
  }
}

function layPiece(px: Uint32Array, { words, place }: Ages, m: Moment, { o, n, c, slope, air: all, by, col, tide: tideRow }: Piece): void {
  const { share, snow, mats } = m
  const { inks } = m.table
  const { ka, kb, ks, a, b } = m.wheel
  const sa = a * 3
  const sb = b * 3
  const reach = m.reach / REACH.cells
  const tide = m.tide.col
  for (let k = 0; k < n; k++) {
    const grain = BAYER[by | ((col + k) & 3)]
    const at = place[o + k]
    const q = at & 127
    const word = words[offsets[q] + o + k]
    const level = (((word >>> sa) & 7) * ka + ((word >>> sb) & 7) * kb + ((word >>> WORD.soft) & 31) * ks + 128) >> 8
    const lies = ((at >>> PLACE.shore) & 255) - SHORE.zero
    const shore = lies - tide[col + k] - tideRow
    let stuff = word >>> WORD.stuff
    let look = looks[q]
    let air = all >= 0 ? all : bandOf(c + slope * k + (grain - 0.5) * STREAM.grain)
    if (look === LOOK.bare && (((at >>> PLACE.reach) & REACH.never) < reach || (((at >>> PLACE.mat) & 1) !== 0 && grain < mats))) {
      look = LOOK.film
    }
    if (shore >= 0) {
      stuff = lies < 0 ? LAID_BARE : stuff
      look = ((at >>> PLACE.cold) & COLDEST) > snow ? LOOK.snow : look
    } else {
      stuff = lies >= 0 ? SHALLOW : stuff
      if (shore > -VEIL && (VEIL + shore) / VEIL + (c + slope * k - 0.5) * 1.6 > 0.35 + grain) {
        air = 3
      }
    }
    const ink = inks[((look * AIRS + air) << SHEET_BITS) | (stuff << LEVEL_BITS) | level]
    px[o + k] = share < 256 ? blended(px[o + k], ink, share) : ink
  }
}

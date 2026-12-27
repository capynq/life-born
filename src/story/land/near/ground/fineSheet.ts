import { MAT_AT } from '../../../../render/closer/light/lut'
import { M } from '../../../../render/closer/mats.constants'
import { clamp, hash, wrap } from '../../../base/math'
import { mixes } from '../../../base/mixes'
import type { Ground } from '../../ground/ground'
import type { NearScreen } from '../nearScreen'
import { CELL_BITS, LIGHT_MID } from './detail'
import { DARK, LIGHT, TILE } from './detail.constants'
import { Dims, type Shade } from './dims'
import { STUFF_OF, tiles } from './tiles'

const BED = STUFF_OF[M.wetSand]
const MASK = TILE - 1
const CELL = (1 << CELL_BITS) - 1
const NOWHERE = -1e9

/* What a point mixes in, for its light from the darkest to the lightest: red and blue, and green, each times its share of 256. */
const LIGHTS = Array.from({ length: LIGHT_MID * 2 }, (_, k) => k - LIGHT_MID)
const TOWARD = LIGHTS.map((v) => (v > 0 ? LIGHT : DARK))
const KEEPS = Int32Array.from(LIGHTS, (v) => 256 - Math.abs(v))
const RED_BLUE = Uint32Array.from(LIGHTS, (v, k) => (TOWARD[k] & 0xff00ff) * Math.abs(v))
const GREEN = Uint32Array.from(LIGHTS, (v, k) => (TOWARD[k] & 0xff00) * Math.abs(v))

/* When a cell of a ground that is made anew takes its new looks, 0 to 1. */
const TURNS = Float32Array.from({ length: TILE * TILE }, (_, k) => hash(k, 47))

/* What lies under the view: the ground, and while it is made anew the one it was, of which `show` is gone. */
export interface Grounds {
  now: Ground
  /* The one beside it that she has come from: where both lie they look the same. */
  from?: Ground | null
  was: Ground | null
  show: number
  shade?: Shade | null
}

/* So many cells of a ground from (left, top) on. */
export interface Part {
  left: number
  top: number
  w: number
  h: number
}

/* A part of the ground at one fineness: the cells it has, their rims ragged, and what grows and lies on it. Cells are counted over the whole world, so that they stay where they are as she flies on to the next ground. Each keeps its place modulo the size, and each row knows what of it is laid: only what is missing is laid anew. */
export class FineSheet {
  fine = 0
  w = 0
  h = 0
  /* All that was asked for is laid. */
  whole = false
  private px = new Int32Array(0)
  private left = 0
  private top = 0
  private of: Ground | null = null
  /* The colours of both grounds as whole numbers with a sign: the page reckons with them in half the time. */
  private inks: { now: Int32Array; was: Int32Array | null } = { now: new Int32Array(0), was: null }
  /* For each row of the sheet: which row of the ground it holds, from which column on, and how much of the new looks. */
  private rows = new Int32Array(0)
  private cols = new Int32Array(0)
  private shown = new Float32Array(0)
  private readonly dims = new Dims()
  private readonly beside = new Int32Array(9)
  private readonly rim = new Int32Array(9)

  /* Some of it is laid, but not all. */
  get begun(): boolean {
    return this.of !== null && !this.whole
  }

  clear(): void {
    this.of = null
    this.whole = false
  }

  private open(fine: number, { w, h }: Part): void {
    this.fine = fine
    this.w = w
    this.h = h
    const all = w * h * fine * fine
    if (this.px.length < all) {
      this.px = new Int32Array(Math.ceil(all * 1.1))
    }
    this.rows = new Int32Array(h).fill(NOWHERE)
    this.cols = new Int32Array(h)
    this.shown = new Float32Array(h)
    this.dims.size(w, h)
  }

  /* Another ground: where it is the same place made anew, what was laid of the old one is turned cell by cell. */
  private take({ now, was, from }: Grounds): void {
    if (was === null && from != null && this.of === from) {
      this.shown.fill(1)
    } else if (this.of !== was || was === null) {
      this.rows.fill(NOWHERE)
    } else {
      this.shown.fill(0)
    }
    this.of = now
    this.inks = { now: signed(now), was: was === null ? null : signed(was) }
    this.beside.forEach((_, k) => (this.beside[k] = (Math.floor(k / 3) - 1) * now.w + (k % 3) - 1))
  }

  /* Lays what is missing of a part, until `until` by the page's clock. */
  bring(on: Grounds, fine: number, part: Part, until = Infinity): void {
    if (fine !== this.fine || part.w !== this.w || part.h !== this.h) {
      this.open(fine, part)
    }
    if (on.now !== this.of) {
      this.take(on)
    }
    if (on.was === null) {
      this.inks.was = null
    }
    this.left = part.left + on.now.at.col
    this.top = part.top + on.now.at.row
    this.whole = false
    for (let row = this.top; row < this.top + this.h; row++) {
      if (this.row(on, row) && performance.now() > until) {
        return
      }
    }
    this.whole = true
  }

  /* Rows whose clouds, waves or green have moved. */
  sweep(on: Grounds, from: number, to: number): void {
    const { row: down } = on.now.at
    for (let row = Math.max(from + down, this.top); row < Math.min(to + down, this.top + this.h); row++) {
      this.cells(on, row, this.left, this.left + this.w)
    }
  }

  /* What hangs over it has moved: a few rows a frame follow. */
  dim(on: Grounds): void {
    this.dims.sweep(on.shade ?? null, this.left, this.top, (row, c0, c1) => this.cells(on, row, c0, c1))
  }

  /* One row as it is wanted; true if there was much to do. */
  private row(on: Grounds, row: number): boolean {
    const { left, w, rows, cols, shown } = this
    const share = on.was === null ? 1 : on.show
    const k = wrap(row, this.h)
    const had = cols[k]
    const fresh = rows[k] !== row || Math.abs(had - left) >= w
    if (fresh) {
      this.cells(on, row, left, left + w)
    } else {
      if (shown[k] < share) {
        this.turn(on, row, shown[k], share)
      }
      if (had !== left) {
        this.cells(on, row, left > had ? had + w : left, left > had ? left + w : had)
      }
    }
    rows[k] = row
    cols[k] = left
    shown[k] = share
    return fresh
  }

  /* The cells of a row that turn new between two shares. */
  private turn(on: Grounds, row: number, from: number, to: number): void {
    const { left, w } = this
    for (let col = left; col < left + w; col++) {
      const at = TURNS[(row & MASK) * TILE + (col & MASK)]
      if (at >= from && at < to) {
        this.cells(on, row, col, col + 1)
      }
    }
  }

  /* Beyond the ground its outermost cells go on. */
  private cells({ now, was, show, shade }: Grounds, row: number, c0: number, c1: number): void {
    const { fine, w, beside, inks } = this
    const all = tiles.of(fine)
    const side = TILE * fine
    const base = wrap(row, this.h) * fine * w * fine
    const down = (row & MASK) * fine * side
    const { at } = now
    const y = row - at.row
    const r = clamp(y, 0, now.h - 1)
    const inside = y > 0 && y < now.h - 1
    const steps = this.dims.of(shade ?? null, row, c0, c1)
    for (let col = c0; col < c1; col++) {
      const x = col - at.col
      const c = clamp(x, 0, now.w - 1)
      const old = was !== null && TURNS[(row & MASK) * TILE + (col & MASK)] >= show
      const g = old ? was : now
      const o = r * now.w + c
      const about = inside && x > 0 && x < now.w - 1 ? beside : this.rimAt(now, r, c)
      const under = g.cell[o]
      /* The bed the water has left keeps the colours of the sea in its tones, not its ripples. */
      const bed = g.wet[under] === 0 && (g.sea?.[under] ?? 0) !== 0
      const tex = all[bed ? BED : STUFF_OF[g.tones[o] >> MAT_AT]]
      if (tex !== null) {
        const d = base + wrap(col, w) * fine
        this.cell((old ? inks.was : null) ?? inks.now, o, about, { tex, t: down + (col & MASK) * fine, d })
        for (let y = 0; y < fine && steps[col - c0] > 0; y++) {
          mixes(this.px, d + y * w * fine, d + y * w * fine + fine, shade!.gives[steps[col - c0]])
        }
      }
    }
  }

  /* Where the nine cells about one lie at the rim of a ground. */
  private rimAt({ w, h }: Ground, row: number, col: number): Int32Array {
    const { rim } = this
    for (let k = 0; k < 9; k++) {
      rim[k] = (clamp(row + Math.floor(k / 3) - 1, 0, h - 1) - row) * w + clamp(col + (k % 3) - 1, 0, w - 1) - col
    }
    return rim
  }

  /* One cell with its small things: `t` is its first point in the tile, `d` that in the sheet. */
  private cell(ink: Int32Array, o: number, about: Int32Array, { tex, t, d }: { tex: Uint16Array; t: number; d: number }): void {
    const { px, fine, w } = this
    const side = TILE * fine
    for (let y = 0; y < fine; y++) {
      const from = t + y * side
      const to = d + y * w * fine
      for (let x = 0; x < fine; x++) {
        const q = tex[from + x]
        const c = ink[o + about[q & CELL]]
        const light = q >> CELL_BITS
        const keeps = KEEPS[light]
        px[to + x] = -16777216 | (((Math.imul(c & 0xff00ff, keeps) + RED_BLUE[light]) >>> 8) & 0xff00ff) | (((Math.imul(c & 0xff00, keeps) + GREEN[light]) >>> 8) & 0xff00)
      }
    }
  }

  /* Onto a smaller sheet that begins at the cell (left, top). */
  copy({ px32, wide, w, h }: NearScreen, left: number, top: number): void {
    const { px, fine } = this
    const out = new Int32Array(px32.buffer, px32.byteOffset, px32.length)
    const side = this.w * fine
    const at = this.of?.at ?? { col: 0, row: 0 }
    const from = wrap(left + at.col, this.w) * fine
    const one = Math.min(wide, side - from)
    for (let j = 0; j < h; j++) {
      const row = wrap(top + at.row + j, this.h) * fine
      for (let y = 0; y < fine; y++) {
        const o = (row + y) * side
        const d = (j * fine + y) * w * fine
        out.set(px.subarray(o + from, o + from + one), d)
        if (one < wide) {
          out.set(px.subarray(o, o + wide - one), d + one)
        }
      }
    }
  }
}

const signed = ({ ink }: Ground): Int32Array => new Int32Array(ink.buffer, ink.byteOffset, ink.length)

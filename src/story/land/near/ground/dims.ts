import { wrap } from '../../../base/math'
import type { Gives } from '../../../base/mixes'

/* What hangs over the ground and dims it: a step for each of its cells, 0 where it is as light as ever. */
export interface Shade {
  /* The steps of the cells `c0` to before `c1` of a row, from the first place of `out` on. */
  row(row: number, c0: number, c1: number, out: Uint8Array): void
  /* What a point becomes at each step. */
  readonly gives: readonly Gives[]
}

/* In so many frames all rows are looked at: a shade moves slowly. */
const FRAMES = 24

/* Which step of a shade each cell of a sheet was laid with. As the shade moves on, only the cells whose step is another one now are laid anew, a few rows a frame: to mix a shade into half the picture each frame costs a hundred times that. */
export class Dims {
  private w = 0
  private h = 0
  private laid = new Uint8Array(0)
  private now = new Uint8Array(0)
  private want = new Uint8Array(0)
  private at = 0
  /* So many rows may still bear some of it. */
  private left = 0

  size(w: number, h: number): void {
    this.w = w
    this.h = h
    this.laid = new Uint8Array(w * h)
    this.now = new Uint8Array(w)
    this.want = new Uint8Array(w)
  }

  /* The steps of some cells of a row that is laid now. */
  of(shade: Shade | null, row: number, c0: number, c1: number): Uint8Array {
    const { now, laid, w, h } = this
    if (shade === null) {
      now.fill(0, 0, c1 - c0)
    } else {
      shade.row(row, c0, c1, now)
      this.left = h
    }
    const from = wrap(row, h) * w
    for (let col = c0; col < c1; col++) {
      laid[from + wrap(col, w)] = now[col - c0]
    }
    return now
  }

  /* Has the cells laid anew that are otherwise dimmed by now, of rows from `top` and columns from `left` on. */
  sweep(shade: Shade | null, left: number, top: number, lay: (row: number, c0: number, c1: number) => void): void {
    const { h } = this
    for (let n = shade === null ? Math.min(this.left, Math.ceil(h / FRAMES)) : Math.ceil(h / FRAMES); n > 0; n--) {
      this.at = (this.at + 1) % h
      this.row(shade, top + wrap(this.at - top, h), left, lay)
      this.left = shade === null ? this.left - 1 : h
    }
  }

  private row(shade: Shade | null, row: number, left: number, lay: (row: number, c0: number, c1: number) => void): void {
    const { want, laid, w, h } = this
    const first = wrap(row, h) * w
    const isOther = (col: number): boolean => laid[first + wrap(col, w)] !== want[col - left]
    const end = left + w
    if (shade === null) {
      want.fill(0)
    } else {
      shade.row(row, left, end, want)
    }
    for (let c0 = left; c0 < end; c0++) {
      const from = c0
      while (c0 < end && isOther(c0)) {
        c0++
      }
      if (c0 > from) {
        lay(row, from, c0)
      }
    }
  }
}

import { BAYER } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Ways, type Bent } from './bent'
import { LENS, WAYS } from './look.constants'

const RED_BLUE = 0xff00ff
const GREEN = 0x00ff00
/* Keeps a place above 0 while it is cut to a whole cell, which is much faster than rounding it. */
const LIFT = 1 << 14

/* Past an edge of the picture it goes on mirrored. */
const within = (v: number, n: number): number => {
  const m = v < 0 ? -v : v >= n ? 2 * n - 2 - v : v
  return m < 0 ? 0 : m >= n ? n - 1 : m
}

/* Bends what is painted already: each cell shows another one, nearer to the place or farther off. Whole cells only, so it stays pixel art. Only the rings that change are painted. */
export class Lens {
  private readonly ways = new Ways()
  private was = new Uint32Array(0)
  private x = 0
  private y = 0
  /* Steps of the table for each cell off, squared, and the rows it reaches. */
  private scale = 0
  private top = 0
  private end = 0

  bend(s: Screen, x: number, y: number, bent: Bent): void {
    const { w, h, px32 } = s
    const { reach } = bent
    this.top = Math.max(0, Math.ceil(y - reach))
    this.end = Math.min(h - 1, Math.floor(y + reach))
    if (reach < 2 || this.end < this.top || x + reach < 0 || x - reach > w - 1) {
      return
    }
    this.ways.lay(bent)
    const { ways: { rings }, top, end } = this
    if (rings.length === 0) {
      return
    }
    if (this.was.length !== px32.length) {
      this.was = new Uint32Array(px32.length)
    }
    this.was.set(px32.subarray(top * w, (end + 1) * w), top * w)
    this.x = x
    this.y = y
    this.scale = WAYS / (reach * reach)
    for (let q = 0; q < rings.length; q += 2) {
      this.ring(s, rings[q] / this.scale, rings[q + 1] / this.scale)
    }
  }

  /* All cells from so far off to so far, both squared: each row of it is one piece, or two beside the hole. */
  private ring(s: Screen, inner: number, outer: number): void {
    const { x, y, top, end } = this
    for (let j = top; j <= end; j++) {
      const d2 = (j - y) * (j - y)
      if (d2 >= outer) {
        continue
      }
      const half = Math.sqrt(outer - d2)
      const from = Math.max(0, Math.ceil(x - half))
      const to = Math.min(s.w - 1, Math.floor(x + half))
      if (d2 >= inner) {
        this.piece(s, j, from, to)
        continue
      }
      const hole = Math.sqrt(inner - d2)
      const left = Math.floor(x - hole)
      this.piece(s, j, from, Math.min(to, left))
      this.piece(s, j, Math.max(from, left + 1, Math.ceil(x + hole)), to)
    }
  }

  private piece({ w, h, px32 }: Screen, j: number, from: number, to: number): void {
    const { was, x, scale, top, end, ways: { across, aside, shade } } = this
    const dy = j - this.y
    const d2 = dy * dy
    const line = j * w
    const row = (j & 3) * 4
    const x0 = x + 0.5 + LIFT
    const y0 = this.y + 0.5 + LIFT
    for (let i = from; i <= to; i++) {
      const dx = i - x
      const k = ((dx * dx + d2) * scale) | 0
      if (k >= WAYS) {
        continue
      }
      const c = across[k]
      const n = aside[k]
      let sx = ((x0 + dx * c - dy * n) | 0) - LIFT
      let sy = ((y0 + dx * n + dy * c) | 0) - LIFT
      if (sx < 0 || sx >= w) {
        sx = within(sx, w)
      }
      if (sy < top || sy > end) {
        sy = Math.min(end, Math.max(top, within(sy, h)))
      }
      const p = was[sy * w + sx]
      const dark = (shade[k] + BAYER[row + (i & 3)]) | 0
      const keep = 256 - ((dark * 256) / LENS.shades)
      px32[line + i] = dark === 0 ? p : 0xff000000 | ((((p & RED_BLUE) * keep) >>> 8) & RED_BLUE) | ((((p & GREEN) * keep) >>> 8) & GREEN)
    }
  }
}

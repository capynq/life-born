import { bayer, mix } from '../base/math'
import type { Screen } from '../base/screen'
import { NARROW } from './narrow.constants'

const STEPS = 256
const FAR = 2

/* The picture closes in from its corners as the air grows thin. The cells lie sorted by how far out they are, so a frame only darkens the outermost of them. */
export class Narrow {
  private cells = new Int32Array(0)
  /* How many cells lie at a distance or further out. */
  private readonly beyond = new Int32Array(STEPS + 1)
  private w = 0
  private h = 0

  /* `much` runs from 0, open, to 1. */
  paint(p: Screen, much: number): void {
    if (much <= 0.01) {
      return
    }
    if (p.w !== this.w || p.h !== this.h) {
      this.sort(p.w, p.h)
    }
    const from = mix(NARROW.open, NARROW.shut, much)
    for (let ring = 0; ring < NARROW.rings; ring++) {
      this.darken(p.px32, this.beyond[Math.min(STEPS, Math.ceil(((from + ring * NARROW.apart) / FAR) * STEPS))])
    }
  }

  /* A quarter of the light goes, less a trace. */
  private darken(px32: Uint32Array, count: number): void {
    for (let k = 0; k < count; k++) {
      const o = this.cells[k]
      const c = px32[o]
      px32[o] = (c - ((c >>> 2) & 0x3f3f3f)) >>> 0
    }
  }

  private sort(w: number, h: number): void {
    this.w = w
    this.h = h
    this.cells = new Int32Array(w * h)
    const at = new Uint8Array(w * h)
    const many = new Int32Array(STEPS)
    for (let j = 0, k = 0; j < h; j++) {
      const y = ((j + 0.5) / h) * 2 - 1
      for (let i = 0; i < w; i++, k++) {
        const x = ((i + 0.5) / w) * 2 - 1
        const d = Math.hypot(x, y) + (bayer(i, j) - 0.5) * NARROW.grain
        at[k] = Math.max(0, Math.min(STEPS - 1, Math.floor((d / FAR) * STEPS)))
        many[at[k]]++
      }
    }
    this.beyond[STEPS] = 0
    for (let q = STEPS - 1; q >= 0; q--) {
      this.beyond[q] = this.beyond[q + 1] + many[q]
    }
    const next = this.beyond.slice(1)
    for (let k = 0; k < at.length; k++) {
      this.cells[next[at[k]]++] = k
    }
  }
}

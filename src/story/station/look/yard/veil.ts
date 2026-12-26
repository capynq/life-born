import type { Screen } from '../../../base/screen'
import type { Frame } from '../plate'

/* What of a painted yard stands before her back: cells marked 1, in the frames that have any. */
export interface Before { box: Frame; cells: Uint8Array; frames(): Iterable<Frame> }

/* Whoever goes along her back passes behind it: it is taken from the picture before he is painted, with the light it has there, and put back after. */
export class Veil {
  private at = new Uint32Array(4096)
  private ink = new Uint32Array(4096)
  private n = 0

  take(s: Screen, { box, cells, frames }: Before, X: number, Y: number, g: number): void {
    this.n = 0
    for (const { left, top, w, h } of frames()) {
      const [x0, x1] = [Math.max(0, Math.ceil(X + left * g)), Math.min(s.w, Math.ceil(X + (left + w) * g))]
      const [y0, y1] = [Math.max(0, Math.ceil(Y + top * g)), Math.min(s.h, Math.ceil(Y + (top + h) * g))]
      for (let j = y0; j < y1; j++) {
        const row = (Math.floor((j - Y) / g) - box.top) * box.w - box.left
        for (let i = x0; i < x1; i++) {
          if (cells[row + Math.floor((i - X) / g)] === 1) {
            this.keep(j * s.w + i, s.px32[j * s.w + i])
          }
        }
      }
    }
  }

  private keep(at: number, ink: number): void {
    if (this.n === this.at.length) {
      const [was, had] = [this.at, this.ink]
      this.at = new Uint32Array(was.length * 2)
      this.ink = new Uint32Array(was.length * 2)
      this.at.set(was)
      this.ink.set(had)
    }
    this.at[this.n] = at
    this.ink[this.n++] = ink
  }

  /* Once: what was taken is gone then. */
  put(s: Screen): void {
    for (let k = 0; k < this.n; k++) {
      s.px32[this.at[k]] = this.ink[k]
    }
    this.n = 0
  }
}

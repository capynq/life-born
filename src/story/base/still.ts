import { Screen } from './screen'

/* What is painted is told by painting it once on black and once on white. */
const BLACK = new Screen()
const WHITE = new Screen()
const FULL = 256

/* A small thing that stands still for long stretches: from the second frame on in which nothing about it changed, it is laid on the picture as it was, not painted anew. */
export class Still {
  private last = ''
  private made = ''
  private at = new Int32Array(0)
  /* For each cell what it adds to the three colours, and how much of the ground it leaves, of 256. */
  private ink = new Uint16Array(0)

  /* `state` names all that `draw` depends on; it touches only the rows from `top` to `end`. */
  paint(s: Screen, state: string, [top, end]: readonly [number, number], draw: (p: Screen) => void): void {
    const now = `${state}|${s.w}|${s.h}|${top}|${end}`
    if (now !== this.last) {
      this.last = now
      draw(s)
      return
    }
    if (now !== this.made) {
      this.make(s, Math.max(0, top), Math.min(s.h, end), draw)
      this.made = now
    }
    this.lay(s)
  }

  /* The same, coming or going: painted once in full and laid on by its share, so that a slow fade makes nothing anew. */
  fade(s: Screen, state: string, [top, end, left, right]: readonly [number, number, number, number], share: number, draw: (p: Screen) => void): void {
    const now = `${state}|${s.w}|${s.h}`
    if (now !== this.made) {
      this.make(s, Math.max(0, top), Math.min(s.h, end), draw, Math.max(0, left), Math.min(s.w, right))
      this.made = now
    }
    this.layBy(s, Math.round(share * FULL))
  }

  private make({ w, h }: Screen, top: number, end: number, draw: (p: Screen) => void, left = 0, right = w): void {
    for (const [p, c] of [[BLACK, 0xff000000], [WHITE, 0xffffffff]] as const) {
      p.size(w, h, false)
      for (let y = top; y < end; y++) {
        p.px32.fill(c, y * w + left, y * w + right)
      }
      draw(p)
    }
    const at: number[] = []
    const ink: number[] = []
    for (let o = top * w + left; o < end * w; o += o % w === right - 1 ? w - right + left + 1 : 1) {
      if (BLACK.px32[o] !== 0xff000000 || WHITE.px32[o] !== 0xffffffff) {
        const [r, g, b] = BLACK.px.subarray(o * 4, o * 4 + 3)
        at.push(o * 4)
        ink.push(r, g, b, Math.round(((WHITE.px[o * 4 + 1] - g) / 255) * FULL))
      }
    }
    this.at = Int32Array.from(at)
    this.ink = Uint16Array.from(ink)
  }

  private lay({ px }: Screen): void {
    const { at, ink } = this
    for (let k = 0, q = 0; k < at.length; k++, q += 4) {
      const o = at[k]
      const keep = ink[q + 3]
      px[o] = ink[q] + ((px[o] * keep) >> 8)
      px[o + 1] = ink[q + 1] + ((px[o + 1] * keep) >> 8)
      px[o + 2] = ink[q + 2] + ((px[o + 2] * keep) >> 8)
    }
  }

  private layBy({ px }: Screen, by: number): void {
    const { at, ink } = this
    for (let k = 0, q = 0; k < at.length; k++, q += 4) {
      const o = at[k]
      const keep = FULL - (((FULL - ink[q + 3]) * by) >> 8)
      px[o] = (ink[q] * by + px[o] * keep) >> 8
      px[o + 1] = (ink[q + 1] * by + px[o + 1] * keep) >> 8
      px[o + 2] = (ink[q + 2] * by + px[o + 2] * keep) >> 8
    }
  }
}

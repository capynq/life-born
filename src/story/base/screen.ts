import { BAYER, type RGB } from './math'

/* (1 - d)² by d²: a round light's fall, looked up instead of a root for each cell. */
const FALL_STEPS = 1024
const FALL: Float32Array = Float32Array.from({ length: FALL_STEPS + 1 }, (_, k) => (1 - Math.sqrt(k / FALL_STEPS)) ** 2)
const MOST_STEPS = 16

/* How much of something is at a place, 0 to 1, told its dither. */
export type Much = (x: number, y: number, grain: number) => number

/* How steeply an oval's rim thins out. */
export const OVAL_RIM = 2.4

/* The picture in its own small cells; the page only enlarges it. */
export class Screen {
  w = 0
  h = 0
  px = new Uint8ClampedArray(0)
  px32 = new Uint32Array(0)
  image: ImageData | null = null
  /* How many points of the buffer one cell is wide: more than 1 only on the sheet a hero is seen on from near. */
  readonly fine: number = 1
  /* How much of the dark each step of a light leaves, by channel. */
  private readonly keepR = new Int32Array(MOST_STEPS + 2)
  private readonly keepG = new Int32Array(MOST_STEPS + 2)
  private readonly keepB = new Int32Array(MOST_STEPS + 2)

  /* `image` false: a sheet that never goes to the page by itself. */
  size(w: number, h: number, image = true): void {
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    const buffer = new ArrayBuffer(w * h * 4)
    this.px = new Uint8ClampedArray(buffer)
    this.px32 = new Uint32Array(buffer)
    this.px32.fill(0xff000000)
    this.image = image ? new ImageData(this.px as Uint8ClampedArray<ArrayBuffer>, w, h) : null
  }

  set(x: number, y: number, r: number, g: number, b: number, a = 1): void {
    const i = Math.floor(x)
    const j = Math.floor(y)
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) {
      return
    }
    const o = (j * this.w + i) * 4
    const p = this.px
    if (a >= 1) {
      p[o] = r
      p[o + 1] = g
      p[o + 2] = b
      return
    }
    p[o] += (r - p[o]) * a
    p[o + 1] += (g - p[o + 1]) * a
    p[o + 2] += (b - p[o + 2]) * a
  }

  ink(x: number, y: number, c: RGB, a = 1): void {
    this.set(x, y, c[0], c[1], c[2], a)
  }

  /* Whatever `paint` puts at whole cells about a place belongs at that very place; a picture of whole cells takes it as it comes. */
  carry(_x: number, _y: number, paint: () => void): void {
    paint()
  }

  /* What `paint` puts down in whole cells may be rounded off where a cell has more points than one. */
  smoothly(paint: () => void): void {
    paint()
  }

  /* A dark oval, whole as far as `core` and dithered from there to its rim. */
  oval(cx: number, cy: number, rx: number, ry: number, core: number, c: RGB, a: number): void {
    this.spread(cx - rx, cy - ry, cx + rx, cy + ry, a, (x, y, grain) => {
      const d = (x - cx) ** 2 / (rx * rx) + (y - cy) ** 2 / (ry * ry)
      return d < 1 && (d < core || (1 - d) * OVAL_RIM > grain) ? c : null
    })
  }

  /* Every cell from (x0, y0) to (x1, y1) takes the ink it is given for its place and its dither; from near every point does. */
  spread(x0: number, y0: number, x1: number, y1: number, a: number, ink: (x: number, y: number, grain: number) => RGB | null): void {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, y1); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, x1); x++) {
        const c = ink(x, y, BAYER[((y & 3) << 2) | (x & 3)])
        if (c !== null) {
          this.set(x, y, c[0], c[1], c[2], a)
        }
      }
    }
  }

  /* Every cell from (x0, y0) to (x1, y1) is covered by `c`, or with `shed` lit by it, as much as it is told; from near every point is. */
  veil(x0: number, y0: number, x1: number, y1: number, c: RGB, much: Much): void {
    this.each(x0, y0, x1, y1, much, (x, y, a) => this.set(x, y, c[0], c[1], c[2], a))
  }

  shed(x0: number, y0: number, x1: number, y1: number, c: RGB, much: Much): void {
    this.each(x0, y0, x1, y1, much, (x, y, a) => this.add(x, y, c[0], c[1], c[2], a))
  }

  private each(x0: number, y0: number, x1: number, y1: number, much: Much, put: (x: number, y: number, a: number) => void): void {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, y1); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, x1); x++) {
        const a = much(x, y, BAYER[((y & 3) << 2) | (x & 3)])
        if (a > 0) {
          put(x, y, a)
        }
      }
    }
  }

  /* Light laid over what is there. */
  add(x: number, y: number, r: number, g: number, b: number, a: number): void {
    const i = Math.floor(x)
    const j = Math.floor(y)
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) {
      return
    }
    const o = (j * this.w + i) * 4
    const p = this.px
    p[o] = 255 - (255 - p[o]) * (1 - (r / 255) * a)
    p[o + 1] = 255 - (255 - p[o + 1]) * (1 - (g / 255) * a)
    p[o + 2] = 255 - (255 - p[o + 2]) * (1 - (b / 255) * a)
  }

  /* A round light in a few dithered steps, so that it stays pixel art. */
  glow(x: number, y: number, r: number, c: RGB, strength: number, steps = 6): void {
    if (strength <= 0.01 || r < 1 || x < -r || y < -r || x > this.w + r || y > this.h + r) {
      return
    }
    for (let q = 0; q <= steps; q++) {
      const a = Math.min(1, (q / steps) * strength)
      this.keepR[q] = Math.round(256 * (1 - (c[0] / 255) * a))
      this.keepG[q] = Math.round(256 * (1 - (c[1] / 255) * a))
      this.keepB[q] = Math.round(256 * (1 - (c[2] / 255) * a))
    }
    const { w, px, keepR, keepG, keepB } = this
    const top = Math.max(0, Math.floor(y - r))
    const end = Math.min(this.h - 1, Math.ceil(y + r))
    const cx = Math.floor(x)
    const cy = Math.floor(y)
    const scale = FALL_STEPS / (r * r)
    for (let j = top; j <= end; j++) {
      const dy = j - y
      const half = Math.sqrt(Math.max(0, r * r - dy * dy))
      const row = ((j - cy) & 3) * 4
      const to = Math.min(w - 1, Math.floor(x + half))
      for (let i = Math.max(0, Math.ceil(x - half)); i <= to; i++) {
        const dx = i - x
        const q = Math.floor(FALL[((dx * dx + dy * dy) * scale) | 0] * steps + BAYER[row + ((i - cx) & 3)])
        if (q > 0) {
          const o = (j * w + i) * 4
          px[o] = 255 - (((255 - px[o]) * keepR[q]) >> 8)
          px[o + 1] = 255 - (((255 - px[o + 1]) * keepG[q]) >> 8)
          px[o + 2] = 255 - (((255 - px[o + 2]) * keepB[q]) >> 8)
        }
      }
    }
  }

  /* A line of light. */
  beam(x0: number, y0: number, x1: number, y1: number, c: RGB, a: number): void {
    const n = Math.min(4096, Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))))
    for (let k = 0; k <= n; k++) {
      this.add(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c[0], c[1], c[2], a)
    }
  }

  /* A line of ink. */
  stroke(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 1): void {
    const n = Math.min(4096, Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))))
    for (let k = 0; k <= n; k++) {
      this.set(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c[0], c[1], c[2], a)
    }
  }

  disc(x: number, y: number, r: number, c: RGB, a = 1): void {
    const cx = Math.round(x)
    const cy = Math.round(y)
    for (let j = Math.floor(-r); j <= r; j++) {
      for (let i = Math.floor(-r); i <= r; i++) {
        if (i * i + j * j <= r * r + 0.4) {
          this.ink(cx + i, cy + j, c, a)
        }
      }
    }
  }
}

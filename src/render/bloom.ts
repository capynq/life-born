import type { Framebuffer } from './framebuffer'

const NORM = 1 / 5
export const BLOOM_PEAK = 170
const BLOOM_GAIN = 1.1

/* The mean of each cell and its two neighbours on either side along one axis, the edge cells standing for what lies past them. */
export function blurPass(src: Float32Array, dst: Float32Array, w: number, h: number, horizontal: boolean): void {
  const step = (horizontal ? 1 : w) * 3
  const n = horizontal ? w : h
  const lines = horizontal ? h : w
  const across = horizontal ? w * 3 : 3
  const tail = Math.max(2, n - 2)
  for (let line = 0; line < lines; line++) {
    const first = line * across
    for (let at = 0; at < Math.min(2, n); at++) {
      edgeMean(src, dst, first, at, n, step)
    }
    for (let at = tail; at < n; at++) {
      edgeMean(src, dst, first, at, n, step)
    }
  }
  if (horizontal) {
    for (let line = 0; line < lines; line++) {
      innerMeans(src, dst, line * across + 2 * step, tail - 2, step, step)
    }
    return
  }
  for (let at = 2; at < tail; at++) {
    innerMeans(src, dst, at * step, lines, across, step)
  }
}

function edgeMean(src: Float32Array, dst: Float32Array, first: number, at: number, n: number, step: number): void {
  const a = first + Math.max(0, at - 2) * step
  const b = first + Math.max(0, at - 1) * step
  const o = first + at * step
  const c = first + Math.min(n - 1, at + 1) * step
  const d = first + Math.min(n - 1, at + 2) * step
  dst[o] = (src[a] + src[b] + src[o] + src[c] + src[d]) * NORM
  dst[o + 1] = (src[a + 1] + src[b + 1] + src[o + 1] + src[c + 1] + src[d + 1]) * NORM
  dst[o + 2] = (src[a + 2] + src[b + 2] + src[o + 2] + src[c + 2] + src[d + 2]) * NORM
}

/* The same mean for `count` cells two or more from either edge. */
function innerMeans(src: Float32Array, dst: Float32Array, from: number, count: number, next: number, step: number): void {
  for (let i = 0, o = from; i < count; i++, o += next) {
    for (let c = o; c < o + 3; c++) {
      dst[c] = (src[c - 2 * step] + src[c - step] + src[c] + src[c + step] + src[c + 2 * step]) * NORM
    }
  }
}

/* One channel of a 4 x 4 block of the plane, in row order; `row` is a row's length. */
function sum16(src: Float32Array, s: number, row: number): number {
  const t = s + row
  const u = t + row
  const v = u + row
  return (
    src[s] + src[s + 3] + src[s + 6] + src[s + 9] +
    src[t] + src[t + 3] + src[t + 6] + src[t + 9] +
    src[u] + src[u + 3] + src[u + 6] + src[u + 9] +
    src[v] + src[v + 3] + src[v + 6] + src[v + 9]
  )
}

export class Bloom {
  factor: number
  width = 0
  height = 0
  rgba: Uint8ClampedArray = new Uint8ClampedArray(0)
  private buffer: Float32Array = new Float32Array(0)
  private scratch: Float32Array = new Float32Array(0)

  constructor(factor = 4) {
    this.factor = Math.max(1, Math.floor(factor))
  }

  process(fb: Framebuffer, intensity = 1): void {
    const f = this.factor
    const w = Math.ceil(fb.width / f)
    const h = Math.ceil(fb.height / f)
    if (w !== this.width || h !== this.height) {
      this.width = w
      this.height = h
      this.buffer = new Float32Array(w * h * 3)
      this.scratch = new Float32Array(w * h * 3)
      this.rgba = new Uint8ClampedArray(w * h * 4)
    }

    this.downsample(fb, w, h)
    blurPass(this.buffer, this.scratch, w, h, true)
    blurPass(this.scratch, this.buffer, w, h, false)
    blurPass(this.buffer, this.scratch, w, h, true)
    blurPass(this.scratch, this.buffer, w, h, false)

    const gain = intensity * BLOOM_GAIN
    const n = w * h
    for (let i = 0; i < n; i++) {
      const o = i * 3
      const q = i * 4
      const r = this.buffer[o] * gain
      const g = this.buffer[o + 1] * gain
      const b = this.buffer[o + 2] * gain
      const m = Math.max(r, g, b)
      const scale = m > 0 ? (BLOOM_PEAK * (1 - Math.exp(-m))) / m : 0
      this.rgba[q] = r * scale
      this.rgba[q + 1] = g * scale
      this.rgba[q + 2] = b * scale
      this.rgba[q + 3] = 255
    }
  }

  private downsample(fb: Framebuffer, w: number, h: number): void {
    const f = this.factor
    const src = fb.emissive
    for (let by = 0; by < h; by++) {
      const y0 = by * f
      const y1 = Math.min(fb.height, y0 + f)
      for (let bx = 0; bx < w; bx++) {
        const x0 = bx * f
        const x1 = Math.min(fb.width, x0 + f)
        if (x1 - x0 === 4 && y1 - y0 === 4) {
          const s = (y0 * fb.width + x0) * 3
          const row = fb.width * 3
          const o = (by * w + bx) * 3
          this.buffer[o] = sum16(src, s, row) / 16
          this.buffer[o + 1] = sum16(src, s + 1, row) / 16
          this.buffer[o + 2] = sum16(src, s + 2, row) / 16
          continue
        }
        let r = 0
        let g = 0
        let b = 0
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const s = (y * fb.width + x) * 3
            r += src[s]
            g += src[s + 1]
            b += src[s + 2]
          }
        }
        const count = (x1 - x0) * (y1 - y0)
        const o = (by * w + bx) * 3
        this.buffer[o] = r / count
        this.buffer[o + 1] = g / count
        this.buffer[o + 2] = b / count
      }
    }
  }
}

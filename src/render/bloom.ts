import type { Framebuffer } from './framebuffer'

const NORM = 1 / 5
export const BLOOM_PEAK = 170
const BLOOM_GAIN = 1.1

/* The mean of each cell and its two neighbours on either side along one axis, the edge cells standing for what lies past them. */
export function blurPass(src: Float32Array, dst: Float32Array, w: number, h: number, horizontal: boolean): void {
  const step = (horizontal ? 1 : w) * 3
  const n = horizontal ? w : h
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3
      const at = horizontal ? x : y
      const a = o - Math.min(2, at) * step
      const b = o - Math.min(1, at) * step
      const c = o + Math.min(1, n - 1 - at) * step
      const d = o + Math.min(2, n - 1 - at) * step
      dst[o] = (src[a] + src[b] + src[o] + src[c] + src[d]) * NORM
      dst[o + 1] = (src[a + 1] + src[b + 1] + src[o + 1] + src[c + 1] + src[d + 1]) * NORM
      dst[o + 2] = (src[a + 2] + src[b + 2] + src[o + 2] + src[c + 2] + src[d + 2]) * NORM
    }
  }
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

import { BAYER, clamp, type RGB } from './math'
import type { Screen } from './screen'

export interface HaloLayer {
  /* How far it reaches, in radii of what shines. */
  reach: number
  colour: RGB
  strength: number
  steps: number
}

const BINS = 2048

/* Several wide lights round one body, worked out once for every distance and dither step, so that a light as large as the picture costs one look-up a cell. */
export class Halo {
  private readonly keep = new Uint8Array(BINS * 16 * 3)
  private readonly reach: number

  constructor(layers: readonly HaloLayer[]) {
    this.reach = Math.max(...layers.map((l) => l.reach))
    const left = new Float64Array(this.keep.length).fill(1)
    for (const layer of layers) {
      this.dim(left, layer)
    }
    for (let k = 0; k < left.length; k++) {
      this.keep[k] = Math.round(255 * clamp(left[k]))
    }
  }

  /* What one light leaves of the dark. It has only so many steps: what each leaves is worked out once. */
  private dim(left: Float64Array, { reach, colour, strength, steps }: HaloLayer): void {
    const [red, green, blue] = colour.map((c) => Float64Array.from({ length: steps + 1 }, (_, step) => 1 - (c / 255) * strength * (step / steps)))
    for (let bin = 0; bin < BINS; bin++) {
      const fall = clamp(1 - (Math.sqrt(bin / BINS) * this.reach) / reach) ** 2 * steps
      if (fall === 0) {
        return
      }
      for (let b = 0; b < 16; b++) {
        const step = Math.floor(fall + BAYER[b])
        const k = (bin * 16 + b) * 3
        left[k] *= red[step]
        left[k + 1] *= green[step]
        left[k + 2] *= blue[step]
      }
    }
  }

  paint(s: Screen, x: number, y: number, r: number): void {
    const far = r * this.reach
    const { w, h, px } = s
    if (x < -far || y < -far || x > w + far || y > h + far) {
      return
    }
    const keep = this.keep
    const scale = BINS / (far * far)
    const cx = Math.floor(x)
    const cy = Math.floor(y)
    const end = Math.min(h - 1, Math.floor(y + far))
    for (let j = Math.max(0, Math.ceil(y - far)); j <= end; j++) {
      const dy = j - y
      const half = Math.sqrt(Math.max(0, far * far - dy * dy))
      const row = ((j - cy) & 3) * 4
      const to = Math.min(w - 1, Math.floor(x + half))
      for (let i = Math.max(0, Math.ceil(x - half)); i <= to; i++) {
        const dx = i - x
        const bin = Math.min(BINS - 1, ((dx * dx + dy * dy) * scale) | 0)
        const k = (bin * 16 + row + ((i - cx) & 3)) * 3
        const o = (j * w + i) * 4
        px[o] = 255 - (((255 - px[o]) * keep[k] + 128) >> 8)
        px[o + 1] = 255 - (((255 - px[o + 1]) * keep[k + 1] + 128) >> 8)
        px[o + 2] = 255 - (((255 - px[o + 2]) * keep[k + 2] + 128) >> 8)
      }
    }
  }
}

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
    for (let bin = 0; bin < BINS; bin++) {
      const at = Math.sqrt(bin / BINS) * this.reach
      for (let b = 0; b < 16; b++) {
        for (let channel = 0; channel < 3; channel++) {
          let left = 1
          for (const { reach, colour, strength, steps } of layers) {
            const fall = clamp(1 - at / reach) ** 2
            left *= 1 - (colour[channel] / 255) * strength * (Math.floor(fall * steps + BAYER[b]) / steps)
          }
          this.keep[(bin * 16 + b) * 3 + channel] = Math.round(255 * clamp(left))
        }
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

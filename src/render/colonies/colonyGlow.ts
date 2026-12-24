import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Framebuffer } from '../framebuffer'
import { PALETTE_RGB } from '../palette'

/* The glow of a colony's lights: a list beside the globe's picture, given out once the picture is on the framebuffer. */
export class ColonyGlow {
  count = 0
  private at = new Int32Array(512)
  private ink = new Uint8Array(512)
  private much = new Float32Array(512)

  clear(): void {
    this.count = 0
  }

  add(k: number, ink: number, much: number): void {
    if (this.count === this.at.length) {
      const more = <T extends Int32Array | Uint8Array | Float32Array>(to: T, from: T): T => {
        to.set(from)
        return to
      }
      this.at = more(new Int32Array(this.count * 2), this.at)
      this.ink = more(new Uint8Array(this.count * 2), this.ink)
      this.much = more(new Float32Array(this.count * 2), this.much)
    }
    this.at[this.count] = k
    this.ink[this.count] = ink
    this.much[this.count++] = much
  }

  /* The picture's corner at (ix, iy): a light something has covered since gives none. */
  shine(fb: Framebuffer, buf: SpriteBuffers, ix: number, iy: number): void {
    const { emissive, pixels, width, height } = fb
    for (let i = 0; i < this.count; i++) {
      const k = this.at[i]
      const ink = this.ink[i]
      const row = (k / buf.stride) | 0
      const x = ix + k - row * buf.stride
      const y = iy + row
      if (buf.index[k] !== ink || x < 0 || y < 0 || x >= width || y >= height || pixels[y * width + x] !== ink) {
        continue
      }
      const o = (y * width + x) * 3
      const glow = this.much[i] / 255
      emissive[o] += PALETTE_RGB[ink * 3] * glow
      emissive[o + 1] += PALETTE_RGB[ink * 3 + 1] * glow
      emissive[o + 2] += PALETTE_RGB[ink * 3 + 2] * glow
    }
  }
}

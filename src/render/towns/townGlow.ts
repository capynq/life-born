import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Framebuffer } from '../framebuffer'
import { PALETTE_RGB } from '../palette'
import { LIGHT_GLOW, LIGHT_INK } from './towns.constants'

/* The glow of a globe's town lights: a list beside its sprite, since a few hundred lit pixels are no reason to carry a glow for all of them. */
export class TownGlow {
  private count = 0
  private at = new Int32Array(512)
  private level = new Uint8Array(512)

  clear(): void {
    this.count = 0
  }

  add(k: number, level: number): void {
    if (this.count === this.at.length) {
      const at = new Int32Array(this.count * 2)
      const levels = new Uint8Array(this.count * 2)
      at.set(this.at)
      levels.set(this.level)
      this.at = at
      this.level = levels
    }
    this.at[this.count] = k
    this.level[this.count++] = level
  }

  /* After the sprite is on the framebuffer, its corner at (ix, iy): whatever has covered a light since has put its glow out. */
  shine(fb: Framebuffer, buf: SpriteBuffers, ix: number, iy: number): void {
    const { emissive } = fb
    for (let i = 0; i < this.count; i++) {
      const k = this.at[i]
      const ink = LIGHT_INK[this.level[i]]
      const y = (k / buf.stride) | 0
      const fx = ix + k - y * buf.stride
      const fy = iy + y
      if (buf.index[k] !== ink || fx < 0 || fy < 0 || fx >= fb.width || fy >= fb.height) {
        continue
      }
      const at = fy * fb.width + fx
      if (fb.pixels[at] !== ink) {
        continue
      }
      const o = at * 3
      const glow = LIGHT_GLOW[this.level[i]] / 255
      emissive[o] += PALETTE_RGB[ink * 3] * glow
      emissive[o + 1] += PALETTE_RGB[ink * 3 + 1] * glow
      emissive[o + 2] += PALETTE_RGB[ink * 3 + 2] * glow
    }
  }
}

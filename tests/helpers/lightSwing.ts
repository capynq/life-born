import type { Framebuffer } from '../../src/render/framebuffer'
import { PALETTE_RGB } from '../../src/render/palette'

const SWING = 0.002

/* The mean light of a picture, 0 to 1. */
export function meanLight(fb: Framebuffer): number {
  let s = 0
  for (const c of fb.pixels) {
    s += (PALETTE_RGB[c * 3] * 0.21 + PALETTE_RGB[c * 3 + 1] * 0.72 + PALETTE_RGB[c * 3 + 2] * 0.07) / 255
  }
  return s / fb.pixels.length
}

/* How often a run of pictures swings between bright and dark, counted once per turn of the light by more than SWING. */
export function lightSwings(light: readonly number[]): number {
  let turns = 0
  let dir = 0
  let at = light[0]
  for (const v of light) {
    if (dir >= 0 && v < at - SWING) {
      turns += dir > 0 ? 1 : 0
      dir = -1
      at = v
    } else if (dir <= 0 && v > at + SWING) {
      dir = 1
      at = v
    } else if ((dir > 0 && v > at) || (dir < 0 && v < at)) {
      at = v
    }
  }
  return turns
}

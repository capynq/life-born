import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { PALETTE_SIZE } from './palette'
import { GROUND_INKS } from './systemSpace.constants'

const isGround = new Uint8Array(PALETTE_SIZE)
for (const ink of GROUND_INKS) {
  isGround[ink] = 1
}

/* One whole pixel of the dim ground of a system: over sky, orbit or belt only, `alpha` of them by the Bayer grid while the view fades. */
export function groundPut(fb: Framebuffer, x: number, y: number, ink: number, alpha: number): void {
  if (x < 0 || y < 0 || x >= fb.width || y >= fb.height || (alpha < 1 && alpha <= bayer(x, y))) {
    return
  }
  const o = y * fb.width + x
  if (isGround[fb.pixels[o]] === 1) {
    fb.pixels[o] = ink
  }
}

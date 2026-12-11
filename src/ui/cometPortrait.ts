import { drawCometBody, type CometLook } from '../render/cometBody'
import { Framebuffer } from '../render/framebuffer'
import { C, PALETTE_RGB } from '../render/palette'

const PORTRAIT_RADIUS_SHARE = 0.16
const TAIL_SHARE = 0.4

/* The card's picture of a comet: drawCometBody into a small palette frame, turned into RGBA (the void is transparent). The nucleus sits toward the star's side of the frame and its tail runs the other way, so the picture reads as the comet does in the sky. */
export function renderCometPortrait(look: CometLook, px: Uint8ClampedArray, art: number): void {
  const fb = new Framebuffer(art, art)
  fb.clear(C.void)
  const x = art / 2 - look.tailX * art * TAIL_SHARE * 0.5
  const y = art / 2 - look.tailY * art * TAIL_SHARE * 0.5
  drawCometBody(fb, x, y, art * PORTRAIT_RADIUS_SHARE, look, { x: -look.tailX, y: -look.tailY })
  for (let k = 0; k < art * art; k++) {
    const index = fb.pixels[k]
    if (index === C.void) {
      continue
    }
    px[k * 4] = PALETTE_RGB[index * 3]
    px[k * 4 + 1] = PALETTE_RGB[index * 3 + 1]
    px[k * 4 + 2] = PALETTE_RGB[index * 3 + 2]
    px[k * 4 + 3] = 255
  }
}

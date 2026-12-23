import { drawCometBody, type CometLook } from '../render/cometBody'
import { cometActivity } from '../render/cometHead'
import { Framebuffer } from '../render/framebuffer'
import { C, PALETTE_RGB } from '../render/palette'

/* The nucleus as a share of the frame: far from its star it has no tail and fills the frame, near it it makes room for one. */
const BARE_SHARE = 0.34
const TAILED_SHARE = 0.2
/* How far from the middle it sits, toward its star, when its tail is longest. */
const TAIL_SHARE = 0.2

/* The card's picture of a comet: drawCometBody into a small palette frame, turned into RGBA (the void is transparent). The nucleus sits in the middle; as its tail grows it moves toward the star's side of the frame and the tail runs the other way, so the picture reads as the comet does in the sky. */
export function renderCometPortrait(look: CometLook, px: Uint8ClampedArray, art: number): void {
  const fb = new Framebuffer(art, art)
  fb.clear(C.void)
  const act = cometActivity(look.rAU)
  const aside = art * TAIL_SHARE * act
  const x = art / 2 - look.tailX * aside
  const y = art / 2 - look.tailY * aside
  drawCometBody(fb, x, y, art * (BARE_SHARE + (TAILED_SHARE - BARE_SHARE) * act), look, { x: -look.tailX, y: -look.tailY })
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

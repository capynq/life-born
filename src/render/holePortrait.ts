import { CloseHole, DEFAULT_AXIS } from './closeHole'
import { holeLadder, rungIndexFor } from './closeHoleLadder'
import { discTone } from './closeHoleShade'
import { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'

const NONE = 255
const TILT = 0.45
const portraitHole = new CloseHole()
const frames = new Map<number, Framebuffer>()

/* How a hole's portrait key follows its feeding: the disc state and a half-decade of brightness, so the card redraws on a real change and not on every wobble. */
export function holeFeedBucket(lambda: number): string {
  const tone = discTone(lambda)
  return tone.on ? `${lambda < 0 ? '-' : '+'}${Math.round(2 * Math.log10(Math.min(1, Math.abs(lambda))))}` : 'q'
}

/* A hole's card portrait is the one hole renderer at the portrait's size: shadow, photon ring and the lensed disc for its feeding, on a transparent ground. */
export function renderHolePortrait(px: Uint8ClampedArray, art: number, radiusPx: number, lambda: number): void {
  let fb = frames.get(art)
  if (fb === undefined) {
    fb = new Framebuffer(art, art)
    frames.set(art, fb)
  }
  fb.clear(NONE)
  if (discTone(lambda).on) {
    holeLadder.ensure(rungIndexFor(radiusPx))
  }
  portraitHole.draw(fb, null, { cx: art / 2, cy: art / 2, shadowPx: radiusPx, lambda, time: 0, axis: DEFAULT_AXIS + TILT })
  for (let k = 0; k < art * art; k++) {
    const index = fb.pixels[k]
    if (index !== NONE) {
      px[k * 4] = PALETTE_RGB[index * 3]
      px[k * 4 + 1] = PALETTE_RGB[index * 3 + 1]
      px[k * 4 + 2] = PALETTE_RGB[index * 3 + 2]
      px[k * 4 + 3] = 255
    }
  }
}

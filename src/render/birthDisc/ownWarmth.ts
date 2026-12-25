import type { Framebuffer } from '../framebuffer'
import { lightOf } from '../glass/glassInks'
import { C, PALETTE_RGB } from '../palette'
import { HOT, WARM_FROM, WARM_LIGHT, WARM_MORE, WARMTH_FADES } from './disc.constants'
import { over } from './discStage'
import { turnedAt } from './turning'

/* A giant thrown out of its system young is still hot from its birth, so with no star near it glows: the ball drawn before is told again, light for light, in the inks of its own warmth. */

/* A ball's rim lies this far past its radius, px. */
const EDGE = 1.3
const inkOf = Uint8Array.from({ length: PALETTE_RGB.length / 3 }, (_, ink) => HOT[Math.round((WARM_FROM + WARM_MORE * (1 - Math.exp(-lightOf(ink) / WARM_LIGHT))) * (HOT.length - 1))])
/* How much of its birth's warmth shows, by the share of its disc's life that is over. */
export function warmthAt(part: number): number {
  return 1 - over(WARMTH_FADES, part)
}

export function warmBall(fb: Framebuffer, cx: number, cy: number, r: number, share: number): void {
  if (share <= 0) {
    return
  }
  const { pixels, width, height } = fb
  const edge = r + EDGE
  const reach = Math.floor(edge)
  for (let y = Math.max(0, cy - reach); y <= Math.min(height - 1, cy + reach); y++) {
    const half = Math.floor(Math.sqrt(edge * edge - (y - cy) * (y - cy)))
    const last = y * width + Math.min(width - 1, cx + half)
    for (let at = y * width + Math.max(0, cx - half); at <= last; at++) {
      const ink = pixels[at]
      if (ink !== C.void && (share >= 1 || turnedAt(ink, at - y * width, y) < share)) {
        pixels[at] = inkOf[ink]
      }
    }
  }
}

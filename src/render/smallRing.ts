import { RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import type { Light } from './closeFrame'
import { RING_SHADOW } from './closeGlobeRing'
import type { Framebuffer } from './framebuffer'
import { RING_BANDS_PER_RADIUS, RING_RAMP } from './globeLight'
import { RING_BLUR, RING_CLEAR_PX, RING_DENSITY, RING_MIN_COS, RING_WIDTH_PX } from './smallWorld.constants'

/* How far a small world's ring reaches from its centre, in px. */
export function smallRingReach(ring: RingSpec, r: number): number {
  return Math.max(r + RING_CLEAR_PX + RING_WIDTH_PX, ring.outer * r)
}

function densityAt(table: Float32Array, share: number): number {
  let sum = 0
  for (let k = -2; k <= 2; k++) {
    sum += table[Math.min(RING_TABLE_SIZE - 1, Math.max(0, Math.round((share + (k * RING_BLUR) / 4) * (RING_TABLE_SIZE - 1))))]
  }
  return sum / 5
}

/* The ink of the ring's band at `share` of its width. */
function bandInk(ring: RingSpec, share: number): number {
  return RING_RAMP[Math.floor((ring.inner + share * (ring.outer - ring.inner)) * RING_BANDS_PER_RADIUS) & 3]
}

/* The far half (behind the world, drawn before it) or the near half of a small world's ring: a whole ellipse in the inks of the ring's inner and outer bands (its finer ones would change with every step of the zoom), its gap kept when a pixel is fine enough to show it, dark where the world stands between it and the star. The near half is the upper one, and pixels are read at their middles, as on the close-up globe. */
export function drawSmallRing(fb: Framebuffer, cx: number, cy: number, r: number, ring: RingSpec, light: Light, near: boolean): void {
  const flat = Math.max(RING_MIN_COS, Math.cos(ring.tilt))
  const out = smallRingReach(ring, r)
  const inner = Math.min(out - RING_WIDTH_PX, Math.max(r + RING_CLEAR_PX, ring.inner * r))
  const table = ringTable(ring)
  const inside = bandInk(ring, 0.25)
  const outside = bandInk(ring, 0.75)
  const high = Math.ceil(out * flat)
  const wide = Math.ceil(out)
  for (let row = near ? -high : 0; row < (near ? 0 : high); row++) {
    const dy = row + 0.5
    for (let column = -wide; column < wide; column++) {
      const dx = column + 0.5
      const across = Math.hypot(dx, dy / flat)
      if (across < inner || across > out) {
        continue
      }
      const share = (across - inner) / (out - inner)
      if (densityAt(table, share) < RING_DENSITY) {
        continue
      }
      const along = dx * light.x + dy * light.y
      const shaded = along < 0 && Math.abs(dx * light.y - dy * light.x) < r
      fb.set(cx + column, cy + row, shaded ? RING_SHADOW : share < 0.5 ? inside : outside)
    }
  }
}

import { MIN_MEMBERS } from '../galaxies/cluster'
import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { fadeSet } from './sceneMath'
import { C } from './palette'

const HINT_GAIN = 0.06
const HINT_MASS_REF = 200
const HINT_SIGMA_FRACTION = 0.45
const HINT_EDGE = 0.62
const HINT_REACH_RADII = 4
const HINT_CUTOFF_SIGMA = 2
const WARM_WHITE: readonly number[] = [1, 0.92, 0.8]
const BLUER_WHITE: readonly number[] = [0.86, 0.93, 1]

/* The galaxy the camera sits in, as a very dim glow at the screen edge toward its centre, behind a deep close-up. It leans on the galaxy's mass and fades out beyond a few galaxy radii. Decorative, so it stays well under the bodies. */
export function drawGalaxyHint(fb: Framebuffer, galaxies: readonly Galaxy[], camera: Camera, mix: number, clouds: CloudLayer | null): void {
  if (!(mix > 0)) {
    return
  }
  let host: Galaxy | null = null
  let best = Infinity
  for (const g of galaxies) {
    if (g.count < MIN_MEMBERS || g.established === false) {
      continue
    }
    const d = Math.hypot(g.cx - camera.x, g.cy - camera.y) / Math.max(g.radius, 1e-9)
    if (d < best) {
      best = d
      host = g
    }
  }
  if (host === null || best > HINT_REACH_RADII) {
    return
  }
  const cx = fb.width / 2
  const cy = fb.height / 2 - camera.lift
  const dx = host.cx - camera.x
  const dy = host.cy - camera.y
  const len = Math.hypot(dx, dy)
  if (!(len > 0)) {
    return
  }
  const edge = Math.min(fb.width, fb.height - camera.covered) * HINT_EDGE
  const x = cx + (dx / len) * edge
  const y = cy + (dy / len) * edge
  const sigma = Math.min(fb.width, fb.height) * HINT_SIGMA_FRACTION
  const amount = mix * HINT_GAIN * Math.log1p(host.stellarMass / HINT_MASS_REF) * (1 - best / HINT_REACH_RADII)
  const tint = host.morph === 'ELLIPTICAL' ? WARM_WHITE : BLUER_WHITE
  if (clouds !== null) {
    clouds.depositBlob(x / CLOUD_FACTOR, y / CLOUD_FACTOR, sigma / CLOUD_FACTOR, tint[0], tint[1], tint[2], amount)
    return
  }
  const reach = HINT_CUTOFF_SIGMA * sigma
  const inv = 1 / (2 * sigma * sigma)
  for (let py = Math.max(0, Math.floor(y - reach)); py <= Math.min(fb.height - 1, Math.ceil(y + reach)); py++) {
    for (let px = Math.max(0, Math.floor(x - reach)); px <= Math.min(fb.width - 1, Math.ceil(x + reach)); px++) {
      const p = Math.min(1, amount * Math.exp(-((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2) * inv))
      if (p > 0) {
        fadeSet(fb, px, py, C.slate, p)
      }
    }
  }
}

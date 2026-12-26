import { bayer, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { NearScreen } from '../near/nearScreen'

const FLAT = 0.62

/* Light that lies on the ground: a round one seen aslant, in a few dithered steps. */
export function pool(s: Screen, x: number, y: number, r: number, c: RGB, strength: number, steps = 5): void {
  if (strength <= 0.01) {
    return
  }
  if (s instanceof NearScreen && s.fine > 1) {
    s.glow(x, y, r, c, strength, steps, FLAT)
    return
  }
  const high = r * FLAT
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  for (let j = Math.ceil(-high); j <= high; j++) {
    const half = Math.sqrt(Math.max(0, r * r - (j / FLAT) ** 2))
    for (let i = Math.ceil(-half); i <= half; i++) {
      const fall = (1 - Math.hypot(i, j / FLAT) / r) ** 2
      const q = Math.floor(fall * steps + bayer(i, j))
      if (q > 0) {
        s.add(cx + i, cy + j, c[0], c[1], c[2], (q / steps) * strength)
      }
    }
  }
}

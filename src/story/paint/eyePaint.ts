import type { Screen } from '../base/screen'
import { EYE } from './ship.constants'

/* The lens she grew at her nose, `r` cells wide in half; it glints now and then. */
export function paintEye(s: Screen, x: number, y: number, r: number, a: number, t: number): void {
  const glint = Math.max(0, Math.sin(t * 1.1)) ** 6
  s.glow(x, y, r * 3 + 3, EYE.light, (0.4 + 0.35 * glint) * a, 4)
  if (r >= 1.5) {
    s.disc(x, y, r + 0.6, EYE.ring, a)
    s.disc(x, y, r - 0.6, EYE.glass, a)
  }
  s.ink(Math.round(x - r * 0.3), Math.round(y - r * 0.3), EYE.light, a)
}

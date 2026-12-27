import { hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { PUFF } from './alive.constants'

const MIST: RGB = [198, 212, 236]

/* What lets go of a breath now and then. */
export interface Vent { x: number; y: number; dx: number; dy: number; everyS: number; at: number }

/* A breath in the cold: grains that fly apart, slow down and are gone. Each comes out of the time alone. */
export function paintBreath(s: Screen, vent: Vent, X: number, Y: number, g: number, t: number, c: RGB = MIST): void {
  const now = t + vent.at
  const age = (((now % vent.everyS) + vent.everyS) % vent.everyS) / PUFF.lastsS
  if (age >= 1 || g < 0.12) {
    return
  }
  const round = Math.floor(now / vent.everyS)
  const long = Math.hypot(vent.dx, vent.dy)
  const [ux, uy] = [vent.dx / long, vent.dy / long]
  for (let k = 0; k < PUFF.grains; k++) {
    const born = k / PUFF.grains * 0.35
    const q = (age - born) / (1 - 0.35)
    if (q <= 0 || q >= 1) {
      continue
    }
    const out = (1 - (1 - q) ** 2.2) * PUFF.far * (0.5 + 0.5 * hash(k, round + 3))
    const off = (hash(k, round + 9) - 0.5) * 2 * PUFF.spread * out
    const [x, y] = [X + (vent.x + ux * out - uy * off) * g, Y + (vent.y + uy * out + ux * off) * g]
    const a = PUFF.a * (1 - q) ** 1.5
    s.ink(x, y, c, a)
    if (g > 0.6) {
      s.ink(x + 1, y, c, a * 0.7)
      s.ink(x, y + 1, c, a * 0.7)
      s.ink(x + 1, y + 1, c, a * 0.4)
    }
  }
}

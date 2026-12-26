import type { Screen } from '../../base/screen'
import type { Flight } from '../flight'
import { SHADOW } from './meeting.constants'
import type { Pose } from '../../paint/shipPaint'

/* Her shadow on the ground of the world she is over: it lies away from the sun, further off the higher she is lifted, and only on the disc. */
export function paintShadow(s: Screen, { lens, meeting }: Flight, p: Pose): void {
  const { on, lift } = meeting
  if (on === null || lift === 0 || lens.all > 0) {
    return
  }
  const [wx, wy, r] = [lens.wx(on), lens.wy(on), lens.wr(on) - 1]
  const off = p.len * (SHADOW.low + (SHADOW.high - SHADOW.low) * lift)
  const [x, y] = [p.x - Math.cos(p.light) * off, p.y - Math.sin(p.light) * off]
  const [long, wide] = [p.len * SHADOW.long, p.len * SHADOW.wide]
  const [c, n] = [Math.cos(p.heading), Math.sin(p.heading)]
  for (let j = Math.max(0, Math.floor(y - long)); j <= Math.min(s.h - 1, y + long); j++) {
    for (let i = Math.max(0, Math.floor(x - long)); i <= Math.min(s.w - 1, x + long); i++) {
      const along = ((i - x) * c + (j - y) * n) / long
      const across = ((j - y) * c - (i - x) * n) / (wide * (along > 0 ? 1 - 0.6 * along : 1))
      const d = along * along + across * across
      if (d < 1 && (i - wx) ** 2 + (j - wy) ** 2 < r * r) {
        s.ink(i, j, SHADOW.c, SHADOW.dark * lift * (d < 0.6 ? 1 : 0.5))
      }
    }
  }
}

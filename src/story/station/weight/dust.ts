import { hash } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beam, Lamp } from '../look/lights'
import type { Solid } from '../walk/solid'
import { DUST } from './seen.constants'

interface Falls { lamp: Lamp; share: Beam['share']; t: number }

/* Dust in his beam: it hangs where nothing weighs anything, and sinks where it weighs a little. */
export function paintDust(s: Screen, X: number, Y: number, on: Solid, { lamp: l, share, t }: Falls): void {
  on.plan.rooms.forEach(({ x0, y0, x1, y1 }, n) => {
    const [w, h] = [x1 - x0, y1 - y0]
    const sinks = on.weightAt(x0 + w / 2, y0 + h / 2) === 'none' ? 0 : DUST.sinks
    const many = Math.floor((w * h) / DUST.per)
    for (let k = 0; k < many; k++) {
      const own = hash(k, 91 + n)
      const x = Math.floor(x0 + hash(k, 71 + n) * w + Math.sin(t * (0.1 + own * 0.2) + k) * DUST.sways)
      const y = Math.floor(y0 + ((hash(k, 81 + n) * h + t * sinks * (0.6 + own)) % h) + (sinks === 0 ? Math.sin(t * 0.13 + k * 2) * DUST.sways : 0))
      const [dx, dy] = [x - l.x, y - l.y]
      const d = Math.hypot(dx, dy)
      const a = d < l.r ? share(dx, dy, d) * (1 - d / l.r) ** 1.4 * DUST.a : 0
      if (a > 0.04) {
        s.ink(X + x, Y + y, DUST.c, a * (0.5 + own * 0.5))
      }
    }
  })
}

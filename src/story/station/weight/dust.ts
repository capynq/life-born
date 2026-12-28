import { clamp, hash } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beam, Lamp } from '../look/lights'
import type { Solid } from '../walk/solid'
import { DUST } from './seen.constants'

/* `sunk`: where the weight comes and goes, how far it has sunk by now. */
interface Falls { lamp: Lamp; share: Beam['share']; t: number; sunk(x: number, y: number): number | null }

/* Dust in his beam: it hangs where nothing weighs anything, sinks where it weighs a little, and where no air is it stands. */
export function paintDust(s: Screen, X: number, Y: number, on: Solid, { lamp: l, share, t, sunk }: Falls): void {
  const { gloom = [], rooms } = on.plan
  rooms.forEach(({ x0, y0, x1, y1 }, n) => {
    /* His light does not come to it. */
    if (Math.hypot(l.x - clamp(l.x, x0, x1), l.y - clamp(l.y, y0, y1)) > l.r + DUST.sways) {
      return
    }
    const still = gloom.some((k) => k.airless === true && k.room.x0 === x0)
    const now = still ? 0 : t
    const [w, h] = [x1 - x0, y1 - y0]
    const own = sunk(x0 + w / 2, y0 + h / 2)
    const falls = own ?? (on.weightAt(x0 + w / 2, y0 + h / 2) === 'none' || still ? 0 : now * DUST.sinks)
    const many = Math.floor((w * h) / DUST.per)
    for (let k = 0; k < many; k++) {
      const much = hash(k, 91 + n)
      const x = Math.floor(x0 + hash(k, 71 + n) * w + Math.sin(now * (0.1 + much * 0.2) + k) * DUST.sways)
      const y = Math.floor(y0 + ((hash(k, 81 + n) * h + falls * (0.6 + much)) % h) + (falls === 0 || own !== null ? Math.sin(now * 0.13 + k * 2) * DUST.sways : 0))
      const [dx, dy] = [x - l.x, y - l.y]
      const d = Math.hypot(dx, dy)
      const a = d < l.r ? share(dx, dy, d) * (1 - d / l.r) ** 1.4 * DUST.a : 0
      if (a > 0.04) {
        s.ink(X + x, Y + y, DUST.c, a * (0.5 + much * 0.5))
      }
    }
  })
}

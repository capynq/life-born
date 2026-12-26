import { hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BALLS } from './inks.constants'
import type { Ball } from './load'

/* Water out of its glass, on its way through the air: a swaying lump, bright above, and drops that come after it. `way`: the way it goes in the picture. */
export function paintPoured(p: Screen, kind: Ball, x: number, y: number, way: { x: number; y: number }, t: number): void {
  const inks = BALLS[kind]
  const long = Math.hypot(way.x, way.y) || 1
  const [u, v] = [way.x / long, way.y / long]
  const drops: readonly { x: number; y: number; r: number }[] = [
    { x, y, r: 3.9 },
    ...[1, 2, 3].map((k) => ({ x: x - u * k * 4.4 + Math.sin(t * 9 + k * 2) * 1.2, y: y - v * k * 4.4 + (hash(k, 71) - 0.5) * 3, r: 2.3 - k * 0.5 })),
  ]
  p.spread(x - 20, y - 20, x + 20, y + 20, 1, (X, Y, grain): RGB | null => {
    for (const d of drops) {
      const [i, j] = [X - d.x, Y - d.y]
      const r = d.r + Math.sin(Math.atan2(j, i) * 3 + t * 11) * 0.35
      const far = Math.hypot(i, j)
      if (far <= r) {
        const k = (i + j) / (r * 2) + grain * 0.2
        return far < r * 0.55 && i + j < -r * 0.45 ? inks[3] : k < 0.05 ? inks[2] : k < 0.4 ? inks[1] : inks[0]
      }
    }
    return null
  })
}

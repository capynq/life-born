import { hash, mix, smooth, wrap } from '../base/math'
import type { Screen } from '../base/screen'
import type { Camera } from './camera'
import type { Lens } from './lens'

/* Dust in the space she flies through, in depths from far to near: how many, how much larger their tile is, how near they lie in shares of the picture's own scale, and how strong. The last is before her. */
const DEPTHS = [
  { all: 90, tile: 900, from: 0.4, to: 0.6, a: 0.28 },
  { all: 70, tile: 900, from: 0.7, to: 1.05, a: 0.4 },
  { all: 40, tile: 1440, from: 1.4, to: 1.95, a: 0.46 },
] as const
/* Nothing of it at rest, all of it from `full` cells a second on; the lines it draws, in cells of the picture for each cell a second, and never longer; and how much a line is fainter than a speck. */
const RUSH = { from: 7, full: 50, long: 0.22, most: 44, fast: 900, more: 0.16, thin: 0.75 } as const
const INK = [160, 180, 224] as const
const OUT = 50

export interface Rush {
  readonly camera: Camera
  readonly lens: Lens
  readonly vx: number
  readonly vy: number
  /* What lies before her, or behind. */
  readonly front: boolean
  readonly share: number
  /* Specks only. */
  readonly calm: boolean
}

/* It tells her speed: specks that pass, each the longer a line the faster she is and the nearer it lies. */
export function paintDust(s: Screen, { camera: c, lens: l, vx, vy, front, share, calm }: Rush): void {
  const v = Math.hypot(vx, vy)
  const shown = share * smooth(RUSH.from, RUSH.full, v)
  if (shown < 0.03) {
    return
  }
  const [ex, ey] = [vx / v, vy / v]
  const base = Math.max(l.z, (0.76 * l.h) / 450)
  DEPTHS.forEach(({ all, tile, from, to, a: own }, d) => {
    if ((d === DEPTHS.length - 1) !== front) {
      return
    }
    const a = (own + Math.min(RUSH.more, v / RUSH.fast * RUSH.more)) * shown
    for (let k = 0; k < all; k++) {
      const n = k + d * 100
      const z = base * mix(from, to, hash(n, 13))
      const x = l.w / 2 + (wrap(hash(n, 11) * tile - c.x, tile) - tile / 2) * z
      const y = l.h / 2 + (wrap(hash(n, 12) * tile - c.y, tile) - tile / 2) * z
      if (x < -OUT || y < -OUT || x > l.w + OUT || y > l.h + OUT) {
        continue
      }
      const long = calm ? 1 : Math.max(1, Math.round(Math.min(RUSH.most, v * z * RUSH.long)))
      for (let q = 0; q < long; q++) {
        s.add(x + ex * q, y + ey * q, INK[0], INK[1], INK[2], a * (long === 1 ? 1 : RUSH.thin * (1 - q / (long + 1))))
      }
    }
  })
}

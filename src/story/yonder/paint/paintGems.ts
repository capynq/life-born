import { hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { nearNeedle } from './nearStones'

/* Needles of a rare stone that grew out of the rock: how far aside, how high, how far each leans. */
const NEEDLES = [[-4, 7, -0.3], [3, 9, 0.22], [0, 13, -0.05], [-2, 5, -0.5], [5, 5, 0.5]] as const

/* `t` lets a slow light go over them. */
export function paintGems(p: Screen, X: number, Y: number, c: RGB, t: number): void {
  p.glow(X, Y - 5, 16, c, 0.24, 5)
  NEEDLES.forEach(([x, high, lean], k) => {
    const lit = 0.8 + 0.2 * Math.sin(t * 1.3 + k * 1.9)
    if (p.fine > 1) {
      nearNeedle(p, { x: X + x, y: Y, high, half: 1.5, lean }, c, lit)
      return
    }
    for (let j = 0; j < high; j++) {
      const half = j > high - 3 ? 0 : 1
      for (let i = -half - 1; i <= half + 1; i++) {
        const at = Math.round(X + x + lean * j) + i
        if (Math.abs(i) > half) {
          p.ink(at, Y - j, [14, 14, 30], 0.55)
          continue
        }
        const f = (i < 0 ? 1.12 : i > 0 ? 0.55 : 0.85) * lit * (0.7 + (0.4 * j) / high) + (hash(k * 31 + j, 5) < 0.1 ? 0.35 : 0)
        p.ink(at, Y - j, [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)])
      }
    }
  })
}

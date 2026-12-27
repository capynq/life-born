import type { RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { INK } from '../../../line/line.constants'

const DARK: RGB = [22, 16, 28]
const COIL = { rx: 8, ry: 4.4, r: 1.5, turns: 3 } as const

/* A coil of rope with the reel in it, its lamp lit, and the hook beside. */
export function paintLyingLine(p: Screen, X: number, Y: number, t: number, shine: number): void {
  const breath = 0.5 + 0.5 * Math.sin(t * 2.1)
  p.glow(X, Y - 3, 20, INK.own, 0.22 + 0.16 * shine * breath, 5)
  p.spread(X - 12, Y - 12, X + 13, Y + 4, 1, (x, y) => {
    let ink: RGB | null = null
    for (let k = 0; k < COIL.turns; k++) {
      const d = Math.hypot((x - X - (k % 2)) / COIL.rx, (y - Y + 1 + k * 1.7) / COIL.ry)
      const off = Math.abs(d - 0.82) * COIL.ry
      if (off < COIL.r * 0.62) {
        ink = Math.sin(Math.atan2(y - Y + 1, x - X) * 16 + k) > 0.1 ? INK.rope : INK.shade
      } else if (off < COIL.r * 0.62 + 0.75 && ink === null) {
        ink = DARK
      }
    }
    const reel = Math.hypot(x - X, (y - Y + 6) * 1.1)
    return reel < 1.4 ? INK.own : reel < 2.6 ? INK.hook : reel < 3.6 ? DARK : ink
  })
  p.stroke(X + 8, Y, X + 12, Y - 3, INK.hook)
  p.stroke(X + 12, Y - 3, X + 12, Y - 6, INK.hook)
  p.stroke(X + 12, Y - 3, X + 9, Y - 5, INK.hook)
  p.glow(X, Y - 6, 7, INK.own, 0.35 + 0.35 * breath, 4)
}

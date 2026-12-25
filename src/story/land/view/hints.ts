import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Foot } from './ship/lander'

const GOLD: RGB = [255, 220, 120]
const UNDER: RGB = [40, 26, 30]
const FEET_INK: RGB = [255, 226, 150]

/* Two small chevrons over what is pointed at: `way` 1 points up, -1 down. */
export function paintWay(p: Screen, x: number, y: number, way: 1 | -1, t: number): void {
  const cx = Math.round(x)
  const cy = Math.round(y + Math.sin(t * 3) * 1.5)
  for (let k = 0; k < 2; k++) {
    for (let a = -4; a <= 4; a++) {
      const b = cy + way * (k * 5 + Math.abs(a))
      p.ink(cx + a, b + 1, UNDER, 0.6)
      p.ink(cx + a, b, GOLD, 1 - k * 0.4)
    }
  }
}

/* Where her feet would stand. */
export function paintFeet(p: Screen, feet: readonly Foot[]): void {
  for (const f of feet) {
    const x = Math.round(f.x)
    const y = Math.round(f.y)
    for (let k = -3; k <= 3; k++) {
      p.ink(x + k, y, FEET_INK, 0.85)
    }
    p.ink(x, y - 1, FEET_INK, 0.85)
    p.ink(x, y + 1, FEET_INK, 0.85)
  }
}

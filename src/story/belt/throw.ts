import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { CABLE, THROW_S } from './belt.constants'
import type { Spot } from './look/lodeLine'

/* Her hooks on their way from her to where they grip, places of the picture. */
export function paintThrow(s: Screen, outS: number, from: Spot, grips: readonly Spot[]): void {
  const f = clamp(outS / THROW_S)
  for (const { x, y } of grips) {
    const [tx, ty] = [from.x + (x - from.x) * f, from.y + (y - from.y) * f]
    s.stroke(from.x, from.y, tx, ty, CABLE.dark)
    s.disc(tx, ty, 1.4, CABLE.tip)
  }
}

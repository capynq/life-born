import { clamp } from '../../base/math'

interface Spot { x: number; y: number }

/* Where something thrown from one place at another comes to: no nearer than `least` and no farther than `most`. `flat`: how much shorter the ground is up and down than across. */
export function castTo(from: Spot, to: Spot, least: number, most: number, flat = 1): Spot {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const d = Math.hypot(dx, dy / flat) || 1
  const k = clamp(d, least, most) / d
  return { x: from.x + dx * k, y: from.y + dy * k }
}

import { clamp } from '../base/math'
import { DRAW } from './leap.constants'

interface Spot {
  x: number
  y: number
}

/* Which way he will go, a unit long, and how hard he is pulled, 0 to 1; 0 is no pull at all. */
export interface Pull extends Spot {
  power: number
}

/* One hand on him, the same on a ground and on a station: he goes where he is pulled to. `from` is where the button took hold of him, so a mere press is no pull. */
export function pullOn(from: Spot, to: Spot): Pull {
  const x = to.x - from.x
  const y = to.y - from.y
  const d = Math.hypot(x, y)
  return d < DRAW.least ? { x: 0, y: 0, power: 0 } : { x: x / d, y: y / d, power: clamp(d / DRAW.full) }
}

import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import type { Spot } from '../hands/weld/seam'
import { SHIP } from '../land/land.constants'
import { onHull } from '../land/view/ship/lander'
import type { Knob } from './knobs'
import { knobSpot } from './knobSpot'

/* Where a knob is seen on her, in the picture of the ground: a plate may stick out over her edge, a knob is always on metal. */
export function knobPlace({ bench, hands }: Works, k: Knob): Spot {
  const { ship, here } = bench
  const plate = hands.spots.at(k.part)
  const on = knobSpot(k)
  const x0 = ship.col
  const y0 = seenAt(here, ship) - ship.z.x - SHIP.leg
  const at = onHull(plate.x + on.x - x0, plate.y + on.y - y0)
  return { x: x0 + at.x, y: y0 + at.y }
}

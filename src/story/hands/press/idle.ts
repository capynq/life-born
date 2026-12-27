import { groundAt } from '../bench'
import { ARM } from '../hands.constants'
import type { Reach } from '../weld/seam'
import type { Works } from '../works'

/* There is nothing for the hands just there: nothing that gear answers, no thing on the ground, and he bears none. */
export function isIdle({ bench, hands }: Works, { x, y }: Reach): boolean {
  const { held, nearby } = hands
  const free = held.item === null || (held.item.kind === 'gleam' && Math.hypot(x - held.at.x, y - held.at.y) > ARM.own)
  return free && hands.pickAt(x, y) === null && nearby.at(x, y) === null && bench.water(groundAt(bench.here, x, y)) === null
}

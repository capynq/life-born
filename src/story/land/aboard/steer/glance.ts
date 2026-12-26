import type { Lean, Sight, Spot } from '../../../danger/lean'
import { seenAt } from '../../../hands/bench'
import type { Cell, Here } from '../../here'
import { NEAREST } from '../../near/near.constants'
import { GLANCE } from './steer.constants'

const { hull, sign, about, edge } = GLANCE

/* Where the picture has its middle and how near it may be, so that what woke him is seen, and she with her sign as well: from as near as both have room. Where they never have, only what woke him is. All in the ground's picture. */
export function glanceOf(ship: Spot, at: Spot, { half, z }: Sight): Lean {
  const [left, right] = [Math.min(ship.x - hull, at.x - about), Math.max(ship.x + hull, at.x + about)]
  const foot = Math.max(ship.y + hull, at.y + about)
  /* The sign is as large from near as from afar. */
  const top = (near: number): number => Math.min(ship.y - Math.max(hull, sign / near), at.y - about)
  const down = (edge.foot - edge.top) / 2 / z
  for (let near: number = NEAREST.ship; near >= NEAREST.far; near--) {
    if ((right - left) * near <= 2 * (half.x * z - edge.side) && (foot - top(near)) * near <= 2 * half.y * z - edge.top - edge.foot) {
      return { col: (left + right) / 2, row: (top(z) + foot) / 2 + down, fits: near }
    }
  }
  return { col: at.x, row: at.y + down, fits: NEAREST.far }
}

/* The same for two places of the ground, as long as something is to be seen `at` one of them. */
export const glanceAt = (here: Here, ship: Cell, at: Cell | undefined, sight: Sight): Lean | null =>
  at === undefined ? null : glanceOf({ x: ship.col, y: seenAt(here, ship) }, { x: at.col, y: seenAt(here, at) }, sight)

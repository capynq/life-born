import { clamp, turnTo } from '../../base/math'
import { BODY, TURN } from './walk.constants'
import type { Walker } from './walker'

type Spot = Readonly<{ x: number; y: number }>

/* Up or down to what he was sent for, if that is by the mast, and else down from it. */
export function alongMast({ on, body }: Walker, { x, y }: Spot): number {
  const off = body.y - BODY.middle - y
  return on.byMast(x, y) ? clamp(off / 4, -1, 1) : -1
}

/* On his line he hangs along it, his arms ahead and his legs behind. */
export function hangs(dt: number, him: Walker, { x, y }: Spot): void {
  const { middle: m, body } = him
  him.turn += turnTo(him.turn, Math.atan2(x - m.x, m.y - y)) * (1 - Math.exp(-dt * TURN.roped))
  const side = (x - m.x) * body.vy - (y - m.y) * body.vx
  if (Math.abs(side) > Math.hypot(x - m.x, y - m.y) * 12) {
    him.left = side > 0
  }
}

import type { Spot } from '../plans/plan'

/* The way from its lamp to a place, told so that it lies between straight up on the right and straight up on the left. */
export function wayTo(lamp: Spot, { x, y }: Spot): number {
  const a = Math.atan2(y - lamp.y, x - lamp.x)
  return a < -Math.PI / 2 ? a + Math.PI * 2 : a
}

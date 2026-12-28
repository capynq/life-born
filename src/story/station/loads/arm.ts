import { met } from '../../line/wrap'
import type { Load } from './carry.constants'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { ARM } from './carry.constants'
import type { Lies, Lying } from './lying'

/* A wall is between them, one of them in the rooms and the other outside. */
export function walled({ on }: Pick<Walker, 'on'>, a: Spot, b: Spot): boolean {
  return on.within(a.x, a.y) !== on.within(b.x, b.y) && met((x, y) => on.hard(x, y), a, b, 1) !== null
}

/* What lies within his arm's reach, with no wall between; `load`: only that kind. */
export function inArm(lying: Lying, walker: Walker, load?: Load): Lies | null {
  const { middle } = walker
  return lying.near(middle, ARM.reach, (k) => (load === undefined || k.load === load) && !walled(walker, middle, k))
}

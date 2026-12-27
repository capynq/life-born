import { nearestShallow } from '../../land/footing'
import { apart } from '../../village/lay/lie'
import { groundAt } from '../bench'
import { goUse } from '../errands'
import type { Hands } from '../hands'
import { ARM } from '../hands.constants'

/* What the button means with nothing in his arms: gear on the same thing has it only where the press is held. */
export function pressEmpty(h: Hands, x: number, y: number, ship: boolean): boolean {
  const got = h.pickAt(x, y)
  if (got === null) {
    return pressBare(h, x, y, ship)
  }
  /* What falls out of the sky is not on her, and does not wait. */
  if (got.target.seen !== undefined && got.target.near(h.bench.pilot)) {
    h.wield(got, { x, y })
    return true
  }
  if (got.target.atOnce === true || !answeredBare(h, x, y, ship)) {
    goUse(h, got, ship)
    return true
  }
  h.either.wait(() => {
    if (!pressBare(h, x, y, ship)) {
      walkTo(h, x, y, ship)
    }
  }, () => goUse(h, got, false))
  return true
}

/* Whether a press there means something with no gear at all; on her it is the way home. */
function answeredBare({ bench, nearby }: Hands, x: number, y: number, ship: boolean): boolean {
  return ship || nearby.at(x, y) !== null || bench.folk.owed(x, y) !== null || bench.water(groundAt(bench.here, x, y)) !== null
}

/* A press the hands did not keep leads him, as it would have at once. */
function walkTo(h: Hands, x: number, y: number, ship: boolean): void {
  const { pilot, here } = h.bench
  if (ship) {
    h.homeward = true
  } else {
    pilot.goal = nearestShallow(here, groundAt(here, x, y))
  }
}

/* Without gear. True when the hands have it. */
function pressBare(h: Hands, x: number, y: number, ship: boolean): boolean {
  const { bench } = h
  const { pilot, here } = bench
  h.fromArms = false
  const k = h.nearby.at(x, y)
  if (k !== null) {
    if (apart(k, pilot) < ARM.reach) {
      h.lift(k)
      h.held.grip = true
    } else {
      h.errand = { what: 'take', thing: k }
      pilot.goal = { col: k.col + (pilot.col < k.col ? -9 : 9), row: k.row + 1 }
    }
    return true
  }
  const owed = ship ? null : bench.folk.owed(x, y)
  if (owed !== null) {
    h.errand = { what: 'ask', to: owed, sent: null }
    return true
  }
  const at = groundAt(here, x, y)
  if (ship || bench.water(at) === null) {
    return false
  }
  if (apart(at, pilot) >= ARM.pool) {
    /* He walks there as to any place, and lifts it when he stands in it. */
    h.errand = { what: 'scoop', at }
    return false
  }
  h.scoop(at)
  h.held.grip = true
  return true
}

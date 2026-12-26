import type { Picked } from '../../gear/gear'
import { nearestShallow } from '../../land/footing'
import { FORE } from '../../land/ground/ground.constants'
import { NAY } from '../../land/pilot/pilot.constants'
import { apart } from '../../village/lay/lie'
import { groundAt, seenAt } from '../bench'
import { goUse, goWeld } from '../errands'
import type { Hands } from '../hands'
import { Melting } from '../weld/melting'
import { AHEAD, ARM, HOME } from '../hands.constants'

/* What the button and the key mean with nothing in his arms. A press does what it has always done; gear on the same thing has it only where the press is held. */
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
  h.either.wait(false, () => {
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

/* The gear for what is to be done where he stands, wherever he looks. */
export const pickNow = (h: Hands): Picked | null => h.gear.pick((force) => h.answerers.ahead(force, h.bench.pilot))

/* The gear that answers what he looks at, from near to farther; seams are the torch's own. */
function pickAhead(h: Hands): Picked | null {
  const { pilot, here } = h.bench
  const y = seenAt(here, pilot) - ARM.breast / 2
  for (const d of AHEAD) {
    const got = h.pickAt(pilot.col + Math.cos(pilot.look) * d, y + Math.sin(pilot.look) * d * FORE)
    if (got !== null && !(got.target instanceof Melting)) {
      return got
    }
  }
  return null
}

/* The key: it welds, takes or scoops, and uses gear towards where he looks. A seam within reach of the torch is welded first, unless another thing is in hand and answers. */
export function keyEmpty(h: Hands): void {
  const { pilot } = h.bench
  const got = pickAhead(h)
  const other = got !== null && got.use.piece === h.gear.chosen && got.target.atOnce !== true
  if (!other && strikes(h)) {
    return
  }
  if (got === null || !got.target.near(pilot)) {
    if (!strikes(h)) {
      keyBare(h, true, got !== null)
    }
    return
  }
  const use = (): void => {
    if (got.target.near(pilot)) {
      h.wield(got, null)
      pilot.stop()
    }
  }
  if (h.torch.within !== undefined || h.nearby.thing !== null || h.nearby.pool !== null) {
    h.either.wait(true, () => keyBare(h, false), use)
  } else {
    use()
  }
}

/* The flame is there at once; let go as soon, the press was not meant for the seam. */
function strikes(h: Hands): boolean {
  if (!h.torch.strike()) {
    return false
  }
  h.bench.pilot.stop()
  h.either.wait(true, () => keyBare(h, false), () => undefined, false)
  return true
}

/* Without gear: what lies there, else home, or, `held` on, to a seam of hers that is still open. Far from all of it, or where something `meant` out of reach or one who lives here stands before the way home, he shakes his head. */
function keyBare(h: Hands, held = true, meant = false): void {
  const { nearby, torch, bench: { pilot, ship, folk } } = h
  const home = (): void => {
    if (meant || folk.beside(pilot)) {
      pilot.nay = NAY.s
    } else {
      h.homeward = true
    }
  }
  if (nearby.thing !== null) {
    h.lift(nearby.thing)
  } else if (nearby.pool !== null) {
    h.scoop(nearby.pool)
  } else if (apart(pilot, ship) > HOME) {
    pilot.nay = NAY.s
  } else if (held && torch.open !== undefined) {
    const seam = torch.open
    h.either.wait(true, home, () => goWeld(h, seam))
  } else {
    home()
  }
}

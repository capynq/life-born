import type { Picked } from '../../gear/gear'
import { nearestShallow } from '../../land/footing'
import { FORE } from '../../land/ground/ground.constants'
import { LINE } from '../../line/line.constants'
import { NAY } from '../../land/pilot/pilot.constants'
import { apart } from '../../village/lay/lie'
import { groundAt, seenAt } from '../bench'
import { goUse, goWeld } from '../errands'
import type { Hands } from '../hands'
import { Melting } from '../weld/melting'
import { AHEAD, ARM, HOME } from '../hands.constants'

/* What the button means with nothing in his arms: gear on the same thing has it only where the press is held. And what F does. */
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

/* He has chosen another tool than the line: F is that one's. */
export const otherTool = ({ gear: { chosen } }: Hands): boolean => chosen !== null && chosen !== LINE

/* Whether F is for something else than the line now: with the line in hand only a seam or what falls on him; else whatever other gear answers. */
export function toolTaken(h: Hands): boolean {
  if (h.busy || otherTool(h)) {
    return true
  }
  const { gear, torch, bench: { pilot, ship } } = h
  const now = pickNow(h)
  if (gear.chosen === LINE) {
    return now?.target.atOnce === true || (h.held.item === null && torch.within !== undefined)
  }
  if (now !== null) {
    return true
  }
  if (h.held.item !== null) {
    return false
  }
  return pickAhead(h)?.target.near(pilot) === true || torch.within !== undefined || (torch.open !== undefined && apart(pilot, ship) <= HOME)
}

/* F, the tool he holds: the gear for what is where he stands or looks. A seam within reach of the torch is welded first, unless the tool in hand answers another thing; near her, it goes to a seam that is open. */
export function keyTool(h: Hands): void {
  const { pilot, ship } = h.bench
  const now = pickNow(h)
  if (h.shoots !== null && !toolTaken(h)) {
    h.shoots()
    return
  }
  if (now !== null) {
    if (h.held.item !== null) {
      h.lay()
    }
    h.wield(now, null)
    return
  }
  if (h.held.item !== null) {
    return
  }
  const got = pickAhead(h)
  const other = got !== null && got.use.piece === h.gear.chosen && got.target.atOnce !== true
  if (!other && strikes(h)) {
    return
  }
  if (got !== null && got.target.near(pilot)) {
    h.wield(got, null)
    pilot.stop()
  } else if (!strikes(h)) {
    const seam = h.torch.open
    if (seam !== undefined && apart(pilot, ship) <= HOME) {
      goWeld(h, seam)
    } else {
      pilot.nay = NAY.s
    }
  }
}

/* The flame is there at once. */
function strikes(h: Hands): boolean {
  if (!h.torch.strike()) {
    return false
  }
  h.bench.pilot.stop()
  return true
}

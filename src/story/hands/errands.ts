import { isPiece } from '../grow/grown'
import type { Cell } from '../land/here'
import { LEAD_S } from '../land/land.constants'
import { apart } from '../village/lay/lie'
import type { Hands } from './hands'
import { ARM } from './hands.constants'
import type { Goal } from './hullSpots'
import { goesTo, type Meeting } from './meeting'
import type { Thing } from './things/load'
import type { Reach, Seam } from './weld/seam'

/* What he was asked to do, once he is there. */
export type Errand = { what: 'take'; thing: Thing } | { what: 'put'; to: Goal } | Meeting | { what: 'weld'; seam: Seam; ship: boolean } | { what: 'scoop'; at: Cell }

/* What was asked for is done when he is there. */
export function run(h: Hands, r: Reach): void {
  const k = h.errand
  const { pilot } = h.bench
  if (k === null) {
    return
  }
  if (k.what === 'take') {
    runTake(h, k.thing, r.held)
  } else if (k.what === 'scoop') {
    /* A button that stays down leads him instead. */
    const led = r.held && h.pressed > LEAD_S
    if (led || pilot.goal === null) {
      h.errand = null
      if (!led) {
        h.scoop(apart(k.at, pilot) < ARM.pool ? k.at : pilot)
      }
    }
  } else if (k.what === 'put') {
    const at = h.spots.at(k.to)
    if (apart(h.spots.stand(k.to), pilot) < 7 || Math.hypot(at.x - pilot.col, at.y - h.held.feet + ARM.breast) < 26) {
      pilot.goal = null
      h.send(k.to)
    } else if (pilot.goal === null) {
      h.errand = null
    }
  } else if ('sent' in k) {
    const there = goesTo(k, pilot)
    h.errand = there === false ? k : null
    if (there === true) {
      meet(h, k)
    }
  } else if (h.torch.near(k.seam)) {
    pilot.goal = null
    h.errand = null
    if (r.held) {
      h.torch.light(k.seam, r)
    }
  } else if (pilot.goal === null) {
    h.errand = null
  }
}

/* He stands before one of those who live here. What she grows by nobody takes from him, not even as a gift. */
function meet(h: Hands, { what, to: { at } }: Meeting): void {
  const { folk } = h.bench
  if (what === 'ask') {
    folk.ask(at)
  } else if (h.held.item !== null && isPiece(h.held.item.kind)) {
    folk.refuse(at)
  } else {
    h.lay(true)
  }
}

function runTake(h: Hands, k: Thing, held: boolean): void {
  const { pilot, yard } = h.bench
  const d = apart(k, pilot)
  if (!yard.things.includes(k)) {
    h.errand = null
  } else if (d < ARM.near || (pilot.goal === null && d < ARM.reach)) {
    h.lift(k)
    pilot.goal = null
    h.errand = null
    h.held.grip = held
    h.fromArms = false
    h.pressed = 1
  } else if (pilot.goal === null) {
    h.errand = null
  }
}

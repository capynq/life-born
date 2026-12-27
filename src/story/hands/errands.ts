import { douses } from '../fire/douse'
import type { Target } from '../force/force'
import type { Picked } from '../gear/gear'
import { isPiece } from '../grow/grown'
import type { Cell } from '../land/here'
import { LEAD_S } from '../land/land.constants'
import { apart } from '../village/lay/lie'
import type { Hands } from './hands'
import { ARM } from './hands.constants'
import type { Goal } from './hullSpots'
import { goesTo, waitsFor, type Meeting } from './meeting'
import type { Thing } from './things/load'
import type { Reach, Seam } from './weld/seam'

/* Gear on a thing; `seen`: where the thing was when he was last sent to it. */
type Using = { what: 'use'; ship: boolean; seen: Cell } & Picked

/* What he was asked to do, once he is there. */
export type Errand = { what: 'take'; thing: Thing } | { what: 'put'; to: Goal } | Meeting | Using | { what: 'scoop'; at: Cell } | { what: 'douse'; target: Target } | { what: 'weld'; seam: Seam; keyed: boolean }

/* So near to where one stands at a seam he is there. */
const STANDS = 3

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
        /* Asked for out in the deep, he lifts it where the dry land ends. */
        h.scoop(apart(k.at, pilot) < ARM.pool ? k.at : (h.nearby.water() ?? pilot))
      }
    }
  } else if (k.what === 'douse') {
    runDouse(h, k.target)
  } else if (k.what === 'weld') {
    runWeld(h, k, r)
  } else if (k.what === 'put') {
    runPut(h, k.to)
  } else if ('sent' in k) {
    const there = goesTo(k, pilot)
    const waits = there === true && waitsFor(k)
    h.errand = there === false || waits ? k : null
    if (there === true && !waits) {
      meet(h, k)
    }
  } else if (k.target.near(pilot)) {
    /* Gear on a thing: into reach, then as long as the button is down. */
    pilot.goal = null
    h.errand = null
    if (r.held) {
      h.wield(k, r)
    }
  } else if (apart(k.target.at, k.seen) > ARM.strays) {
    goUse(h, k, k.ship)
  } else if (pilot.goal === null) {
    h.errand = null
  }
}

/* He stands where he can put it there. */
function setsFrom({ spots, held, bench: { pilot } }: Hands, to: Goal): boolean {
  const at = spots.at(to)
  return apart(spots.stand(to), pilot) < 7 || Math.hypot(at.x - pilot.col, at.y - held.feet + ARM.breast) < 26
}

/* Into her or on to her: from where he is, or he steps along her to it. */
export function goPut(h: Hands, to: Goal): void {
  if (setsFrom(h, to)) {
    h.send(to)
  } else {
    h.errand = { what: 'put', to }
    h.bench.pilot.goal = h.spots.stand(to)
  }
}

/* He bears it to its place on her. */
function runPut(h: Hands, to: Goal): void {
  const { pilot } = h.bench
  if (setsFrom(h, to)) {
    pilot.goal = null
    h.send(to)
  } else if (pilot.goal === null) {
    h.errand = null
  }
}

/* He is sent to where one stands to use gear on a thing. */
export function goUse(h: Hands, { use, target }: Picked, ship: boolean): void {
  const { col, row } = target.at
  h.bench.pilot.goal = target.stand
  h.errand = { what: 'use', use, target, ship, seen: { col, row } }
}

/* The flame on an open seam: at once where he can reach it and be seen, else he steps round to it first. `keyed`: by the key, else by the button. */
export function goWeld(h: Hands, seam: Seam, keyed: boolean): void {
  const { pilot } = h.bench
  if (h.torch.lies(seam)) {
    h.errand = null
    pilot.goal = null
    h.torch.light(seam, h.pointer, keyed)
    pilot.stop()
    return
  }
  pilot.goal = h.spots.stand(seam.part)
  h.errand = { what: 'weld', seam, keyed }
}

/* On his way there; he welds as soon as he can, if key or button is still down: whichever, but where the button walks him only the one that sent him. */
function runWeld(h: Hands, { seam, keyed }: { seam: Seam; keyed: boolean }, r: Reach): void {
  const { pilot } = h.bench
  const down = r.walks === true ? (keyed ? r.key : r.held) : r.key || r.held
  const can = down && h.torch.lies(seam)
  const there = apart(h.spots.stand(seam.part), pilot) < STANDS
  if (seam.left === 0 || there || pilot.goal === null || can) {
    h.errand = null
    pilot.goal = null
    if (can) {
      goWeld(h, seam, keyed)
    }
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
    h.hand(true)
  }
}

/* On his way to a fire with water. */
function runDouse(h: Hands, target: Target): void {
  const { pilot } = h.bench
  if (h.held.item === null || target.over?.() === true) {
    h.errand = null
  } else if (target.near(pilot)) {
    douses(h, target)
  } else if (pilot.goal === null) {
    h.errand = null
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

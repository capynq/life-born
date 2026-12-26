import type { Hands } from '../hands/hands'
import { isBall } from '../hands/things/load'
import { seenAt } from '../hands/bench'
import { FALL } from '../hands/hands.constants'
import type { Target } from '../force/force'
import { DOUSE } from './fire.constants'

/* The ball of water in his hands goes to the house that burns: from here if he is near enough, else he runs there with it. */
export function douses(h: Hands, target: Target): void {
  const { pilot } = h.bench
  if (target.near(pilot)) {
    pilot.goal = null
    h.errand = null
    throwAt(h, target)
  } else {
    pilot.goal = target.stand
    h.errand = { what: 'douse', target }
  }
}

/* What water in his hands is for at a place of the picture, or by the key where he stands. */
export function douseAt(h: Hands, at: { x: number; y: number } | null): Target | null {
  const { held: { item }, answerers, bench: { pilot } } = h
  return item === null || !isBall(item.kind) ? null : at === null ? answerers.ahead('water', pilot) : answerers.aim('water', at.x, at.y)
}

/* In a high bow, so that it comes down on the roof. */
function throwAt(h: Hands, { at }: Target): void {
  const { held, bench } = h
  const { item } = held
  if (item === null) {
    return
  }
  const { pilot, here } = bench
  const z = Math.max(4, seenAt(here, pilot) - held.at.y)
  const rise = here.height(at.col, at.row) - here.height(pilot.col, pilot.row)
  held.empty()
  if (isBall(item.kind)) {
    held.poured(item.kind)
  }
  pilot.turn(at.col - pilot.col, at.row - pilot.row)
  h.loose.toss(item, { col: held.at.x, row: pilot.row + 1 }, { z, vc: (at.col - held.at.x) / DOUSE.s, vr: (at.row - pilot.row - 1) / DOUSE.s, vz: (FALL.pull * DOUSE.s) / 2 + (rise - z) / DOUSE.s })
}

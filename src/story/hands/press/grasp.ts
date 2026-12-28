import { douseAt, douses } from '../../fire/douse'
import { BODY_AT } from '../../land/land.constants'
import { DOFFS } from '../../suit/suit.constants'
import { sheds } from '../../suit/wear'
import { apart } from '../../village/lay/lie'
import { groundAt, seenAt } from '../bench'
import { goPut, goWeld } from '../errands'
import type { Hands } from '../hands'
import { ARM, TORCH } from '../hands.constants'
import type { Item } from '../things/load'

/* What a press of the left button does for his hands at a place of the picture, and what the pointer shows there before it. */
export interface Grasp {
  does: 'take' | 'own' | 'put' | 'weld' | 'scoop' | 'douse' | 'doff'
  /* The place itself, in the picture of the ground. */
  x: number
  y: number
  /* It lies beyond his arm: a press only shows that. */
  far?: boolean
  run(): void
}

/* Only his hands, and nothing that walks him but along her while he works at her: on empty ground, on her with nothing to do there, on one who lives here or far away there is none. `ship`: the place is on her. */
export const graspAt = (h: Hands, x: number, y: number, ship: boolean): Grasp | null => (h.held.item === null ? bare(h, x, y, ship) : laden(h, h.held.item, x, y))

function bare(h: Hands, x: number, y: number, ship: boolean): Grasp | null {
  const { spots, nearby, bench } = h
  const { here, pilot } = bench
  const seam = spots.seamAt(x, y, TORCH.seam)
  const thing = nearby.at(x, y)
  const at = thing === null ? null : { x: thing.col, y: seenAt(here, thing) - (thing.air?.z ?? 0) }
  if (seam !== null) {
    const on = spots.at(seam.part)
    if (at === null || Math.hypot(on.x - x, on.y - y) <= Math.hypot(at.x - x, at.y - y)) {
      return { does: 'weld', ...on, far: !spots.by, run: () => goWeld(h, seam, false) }
    }
  }
  if (thing !== null && at !== null) {
    return { does: 'take', ...at, far: apart(thing, pilot) >= ARM.reach, run: () => {
      h.fromArms = false
      h.lift(thing)
      h.held.grip = true
    } }
  }
  const pool = groundAt(here, x, y)
  if (ship || apart(pool, pilot) >= ARM.pool || bench.water(pool) === null) {
    return himself(h, x, y, ship)
  }
  return { does: 'scoop', x, y, run: () => {
    h.fromArms = false
    h.scoop(pool)
    h.held.grip = true
  } }
}

/* On himself, with nothing else there: held on, it takes the mask off his face. */
function himself(h: Hands, x: number, y: number, ship: boolean): Grasp | null {
  const { bench: { here, pilot } } = h
  const up = seenAt(here, pilot) - y
  const wears = !ship && Math.abs(x - pilot.col) < BODY_AT.half && up > BODY_AT.under && up < BODY_AT.top && sheds(h) !== null
  return wears ? { does: 'doff', x: pilot.col, y: seenAt(here, pilot) - DOFFS.z - 5, run: () => h.doff.grabs({ x, y }) } : null
}

function laden(h: Hands, { kind }: Item, x: number, y: number): Grasp | null {
  const { held, spots, bench: { pilot } } = h
  if (Math.hypot(x - held.at.x, y - held.at.y) < ARM.own) {
    return { does: 'own', ...held.at, run: () => {
      h.fromArms = true
      held.grip = true
    } }
  }
  const fire = douseAt(h, { x, y })
  if (fire !== null) {
    return { does: 'douse', x, y, far: !fire.near(pilot), run: () => douses(h, fire) }
  }
  const to = spots.takes(kind, x, y, ARM.near)
  return to === null ? null : { does: 'put', ...spots.at(to), far: !spots.by, run: () => goPut(h, to) }
}

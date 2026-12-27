import { DOUSE } from '../fire/fire.constants'
import type { Goal } from '../hands/hullSpots'
import { seenAt } from '../hands/bench'
import type { Cell, Here } from '../land/here'
import { FORE } from '../land/ground/ground.constants'
import { LADDER } from '../land/land.constants'
import type { LandScene } from '../land/landScene'
import type { Near } from '../land/near/near'
import { apart } from '../village/lay/lie'
import type { Hut } from '../village/village'
import type { Act, Cue, Spot } from './cue'
import { GROUND_CUE } from './hints.constants'
import { Guide } from './guide'
import { alongOf } from './legs'

/* A hint is no larger from near, but stays at the thing it is about, and beside those it must not hide: they have grown. */
export function seenFrom(near: Near, cue: Cue): Cue {
  const { x, y, to, clear, hang } = cue
  const at = (k: Spot): Spot => ({ x: near.across(k.x), y: near.down(k.y) })
  return {
    ...cue,
    ...at({ x, y }),
    ...(to === undefined ? {} : { to: at(to) }),
    ...(hang === undefined ? {} : { hang: near.down(hang) }),
    ...(clear === undefined ? {} : { clear: clear.map((k) => ({ ...at(k), half: k.half * near.z, high: k.high * near.z })) }),
  }
}

/* A place of the picture, kept on the ground that is seen there however the view moves. */
export function pinned(near: Near, here: Here, x: number, y: number): () => Spot {
  const { view } = here
  const col = view.cx + (near.fx + x / near.z - view.sx) / view.z
  const row = view.cy + (near.fy + y / near.z - view.sy) / view.z
  return () => ({ x: near.across(here.x(col)), y: near.down(here.flat(row)) })
}

/* Where a hint stands on a ground, and which key leads to what it is about. */
export class Placing {
  readonly guide: Guide

  constructor(private readonly land: LandScene) {
    this.guide = new Guide(land.afoot)
  }

  overHim(act: Act): Cue {
    return this.onGround(act, this.land.afoot.pilot, GROUND_CUE.pilot)
  }

  /* Over the place it is about, but clear of the ship herself, and `aside` of the sockets that are seen there. */
  onHull(act: Act, goal: Goal, aside = 0): Cue {
    const { here, works, ship } = this.land
    const at = works.hands.spots.at(goal)
    const to = { x: here.x(at.x), y: here.flat(at.y) }
    return { act, off: apart(this.land.afoot.pilot, works.hands.spots.stand(goal)), x: to.x + aside, y: Math.min(to.y - 6, here.y(ship.row, ship.col) - GROUND_CUE.ship), to }
  }

  onGround(act: Act, at: Cell, over: number): Cue {
    const { here } = this.land
    return { act, x: here.x(at.col), y: here.flat(seenAt(here, at)) - over }
  }

  /* A thing on the ground, its moving picture clear of her and of him. */
  byThing(act: Act, at: Cell, over: number): Cue {
    const { here, ship, afoot, near } = this.land
    const { sheet } = GROUND_CUE
    const [aside, high] = [sheet.x / near.z, sheet.y / near.z]
    const cue: Cue = { ...this.onGround(act, at, over), off: apart(afoot.pilot, at) }
    const covers = [ship, afoot.pilot].some((k) => k !== at && Math.abs(here.x(k.col) - cue.x) < aside && cue.y - here.y(k.row, k.col) > 0 && cue.y - here.y(k.row, k.col) < high)
    return covers ? { ...cue, hang: cue.y + over + sheet.hang - GROUND_CUE.under / 2 } : cue
  }

  under(cue: Cue): Cue {
    return { ...cue, hang: cue.y - GROUND_CUE.under / 2 }
  }

  /* The same hint while the thing is too far off, with the key that leads to within `near` of it; none where no way does. The last step is too short for a way: that key points straight at it. */
  led(cue: Cue, to: Cell, near: number): Cue | null {
    const { pilot } = this.land.afoot
    const off = apart(pilot, to)
    const way = this.guide.toward(cue.act, to, near)
    const close = off < near + GROUND_CUE.close && !this.guide.cut(cue.act)
    const toward = way ?? (close ? alongOf(to.col - pilot.col, (to.row - pilot.row) / FORE) : null)
    return toward === null ? null : { ...cue, far: true, close, toward, off: cue.off ?? off }
  }

  /* As near to a burning house as the water flies. */
  toFire(cue: Cue, hut: Hut): Cue | null {
    const near = hut.r + DOUSE.near
    return apart(this.land.afoot.pilot, hut) < near ? cue : this.led({ ...cue, way: 'quench' }, hut, near)
  }

  /* To the foot of her ladder, and up it. */
  home(cue: Cue): Cue | null {
    const { pilot, door } = this.land.afoot
    return apart(pilot, door) < LADDER.draws ? { ...cue, far: true, toward: 'w' } : this.led(cue, door, LADDER.draws)
  }
}

import { clamp, hash } from '../../base/math'
import type { Make } from '../ships/make'
import type { HomeKept } from '../within/deeds/kept'
import { SHIP_BOX } from '../plans/yard.constants'
import { GROWS, WORTH, YARD } from './growth.constants'

/* What a save keeps of a yard: whose it is, how many plates the pilot has set in all, and which of them are on the ship that lies there now. */
export interface YardKept {
  civ: number
  /* The year they reached the stars. */
  risen: number
  own: number
  ship: number
  set: number[]
  /* What he did in its rooms, once he did something. */
  home?: HomeKept
}

/* A ship in the making: which one it is, how far it is, 0 to 1, and which plates are on. */
export interface Hull {
  ship: number
  grown: number
  bays: number
  on: ReadonlySet<number>
}

export const newYard = (civ: number, risen: number): YardKept => ({ civ, risen, own: 0, ship: 0, set: [] })

/* All a people has built in its yard, in ships. */
export function workOf({ civ, own, risen }: YardKept, year: number): number {
  const takes = YARD.ship * (1 + YARD.varies * (hash(civ, 61) * 2 - 1))
  return Math.max(0, year - risen - YARD.after) / takes + own * WORTH
}

/* How a ship of this make is, so far grown, with the plates he set on her himself. */
export function grownTo({ bays: most, first, order }: Make, ship: number, grown: number, set: readonly number[] = []): Hull {
  const bays = Math.min(most, first + Math.floor((most - first) * clamp(grown / GROWS.ribbed)))
  const count = Math.floor(order.length * clamp((grown - GROWS.plates) / (1 - GROWS.plates)))
  return { ship, grown, bays, on: new Set([...order.slice(0, count), ...set]) }
}

/* The ship that lies there now, each made in her own way. Whatever he set on one that has left went with her. */
export function hullOf(kept: YardKept, year: number, makeOf: (ship: number) => Make): Hull {
  const work = workOf(kept, year)
  const ship = Math.floor(work)
  if (ship !== kept.ship) {
    kept.ship = ship
    kept.set = []
  }
  return grownTo(makeOf(ship), ship, work - ship, kept.set)
}

/* Where a plate of his own can go: on her back, between ribs that stand, and first where the others are at work. */
export const openSeats = (make: Make, { bays, on }: Hull, most: number): number[] => make.order.filter((s) => make.isBack(s) && make.bayOf(s) < bays && !on.has(s)).slice(0, most)

/* Between which columns one ship is another than before, or null if she is the same. */
export function changed(make: Make, a: Hull, b: Hull): { x0: number; x1: number } | null {
  if (a.ship !== b.ship) {
    return { x0: SHIP_BOX.left, x1: SHIP_BOX.left + SHIP_BOX.w }
  }
  const at: number[] = []
  for (const [p, q] of [[a, b], [b, a]]) {
    for (const s of p.on) {
      if (!q.on.has(s)) {
        at.push(...make.span(s))
      }
    }
  }
  const [least, most] = [Math.min(a.grown, b.grown), Math.max(a.grown, b.grown)]
  for (const { at: when, x0, x1 } of make.moments) {
    if (least <= when && most > when) {
      at.push(x0, x1)
    }
  }
  if (a.bays !== b.bays) {
    at.push(make.tail(Math.min(a.bays, b.bays)) - 20, make.tail(Math.max(a.bays, b.bays)) + 26)
  }
  return at.length === 0 ? null : { x0: Math.min(...at), x1: Math.max(...at) }
}

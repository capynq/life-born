import { hash, TAU } from '../../base/math'
import type { Hands } from '../../hands/hands'
import { MIDDLE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { overHomes } from '../../village/homes'
import { apart, offBy, ringSearch } from '../../village/lay/lie'
import { garbThing } from '../lies'
import { Suit } from '../suit'
import { offered, placeOf } from './first'
import { CLEAR, LAID, ON_STAFF, type MaskPlace } from './offer.constants'

/* Dry and even ground with nothing on it. */
export const isFree = (here: Here, things: readonly Cell[]) => (at: Cell): boolean => {
  const { ground: g } = here
  if (g === null || here.at(at.col, at.row) < 0 || here.wet(at.col, at.row) > 0 || overHomes(g.hamlets, at)) {
    return false
  }
  const high = here.height(at.col, at.row)
  return [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([x, y]) => {
    const by = offBy(at, x * CLEAR.by, y * CLEAR.by)
    return Math.abs(here.height(by.col, by.row) - high) <= CLEAR.even && here.wet(by.col, by.row) === 0
  }) && [g.trees, g.stones, things].every((all) => all.every((k) => apart(k, at) > CLEAR.by))
}

/* Beside what it lies on this ground, the same each time; null where there is nothing of that here. */
function lieFor(place: MaskPlace, { bench: { yard: { key, wreck }, here: { ground } }, gear: { suit } }: Hands): Cell | null {
  if (place === 'den') {
    return suit.den === null ? null : offBy(suit.den, LAID.den.x, LAID.den.y)
  }
  if (place === 'wreck') {
    return wreck === null ? null : offBy(wreck, LAID.wreck.x, LAID.wreck.y)
  }
  if (key === null || ground === null || (suit.reach.people && (!ground.bears || ground.airless))) {
    return null
  }
  const a = hash(key.spot, 821) * TAU
  return offBy(MIDDLE, Math.cos(a) * LAID.staff, Math.sin(a) * LAID.staff)
}

/* The mask comes to lie where this universe has it, out of his sight. After he has been at another star every ground with life may have one. */
export function laysMask(h: Hands): void {
  const { bench, gear: { suit } } = h
  const { here, pilot, yard, finds: { lore } } = bench
  if (Suit.soon || yard.key === null || yard.things.some((k) => k.kind === 'mask') || !offered(bench, suit, 'mask')) {
    return
  }
  const own = placeOf(suit)
  const kinds: readonly MaskPlace[] = lore.times('leap') > 0 && own !== 'staff' ? [own, 'staff'] : [own]
  for (const place of kinds) {
    const about = lieFor(place, h)
    const at = about === null ? null : ringSearch(about, LAID.step, LAID.seek, isFree(here, yard.things))
    if (at !== null) {
      if (apart(at, pilot) > LAID.unseen) {
        const thing = { ...garbThing('mask', at, suit), shape: place === 'staff' ? ON_STAFF : 0 }
        suit.offer = { key: yard.key, thing }
        yard.things.push(thing)
      }
      return
    }
  }
}

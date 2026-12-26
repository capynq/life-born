import { apart } from '../lay/lie'
import type { Item } from '../../hands/things/load'
import type { Cell } from '../../land/here'
import type { Person } from '../folk/person'
import type { Place } from '../folk/place'
import { isGift, type Role } from '../roles/role'
import { HAND } from '../roles/roles.constants'
import type { Comer } from './giving'
import { GIFT, WARMTH } from './meet.constants'

/* A village of shy people does not let him come near. */
export const isShy = ({ manner }: Pick<Place, 'manner'>): boolean => manner.warmth < WARMTH.shy

/* Someone for whom a thing is, from how near he is given it, and what it would make of him: null when it would nothing. */
export interface Taker {
  at: Cell
  near: number
  role: Role | null
}

/* How near one goes to one who does not come nearer himself. */
export const nearTo = ({ manner }: Pick<Place, 'manner'>): number => Math.max(GIFT.beside + GIFT.before, manner.near * GIFT.from)

/* Within `far` of him the nearest it could make someone of, but nobody who lies knocked over. */
export function takerOf(places: readonly Place[], item: Pick<Item, 'kind'>, from: Cell, far: number): Taker | null {
  let best: Taker | null = null
  let least = far
  for (const place of places) {
    const role = place.giving.makes(item)
    for (const at of role === null ? [] : place.folk) {
      const off = apart(at, from)
      if (off < least && at.role === null && !at.looks.child && !at.hidden && at.fallen === 0 && !at.called) {
        best = { at, role, near: isShy(place) ? nearTo(place) : HAND.reach }
        least = off
      }
    }
  }
  return best
}

/* Which of those who live here turns to him and waits, when he comes with something in his arms: the one he goes to, else the nearest it could make someone of. That one stays it until another is clearly nearer. Who lies knocked over is given nothing. */
export function offeredTo(places: readonly Place[], { pilot, bears, aims }: Comer, was: Person | null): Person | null {
  if (pilot === null || bears === null || !isGift(bears)) {
    return null
  }
  let best: Person | null = null
  let least: number = HAND.sees
  for (const place of places.filter((k) => !isShy(k))) {
    const some = place.giving.makes(bears) !== null
    for (const k of place.folk) {
      if (k === aims && !k.hidden) {
        return k.fallen > 0 ? null : k
      }
      const off = apart(k, pilot) - (k === was ? HAND.stays : 0)
      if (off < least && !k.looks.child && !k.hidden && k.fallen === 0 && !k.called && (!some || k.role === null)) {
        best = k
        least = off
      }
    }
  }
  return best
}

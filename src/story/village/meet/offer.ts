import { apart } from '../lay/lie'
import type { Person } from '../folk/person'
import type { Place } from '../folk/place'
import { isGift } from '../roles/role'
import { HAND } from '../roles/roles.constants'
import type { Comer } from './giving'
import { WARMTH } from './meet.constants'

/* A village of shy people does not let him come near. */
export const isShy = ({ manner }: Pick<Place, 'manner'>): boolean => manner.warmth < WARMTH.shy

/* Which of those who live here turns to him and waits, when he comes with something in his arms: the one he goes to, else the nearest it could make someone of. That one stays it until another is clearly nearer. */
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
        return k
      }
      const off = apart(k, pilot) - (k === was ? HAND.stays : 0)
      if (off < least && !k.looks.child && !k.hidden && !k.called && (!some || k.role === null)) {
        best = k
        least = off
      }
    }
  }
  return best
}

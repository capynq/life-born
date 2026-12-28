import type { Bench } from '../../hands/bench'
import { hash } from '../../base/math'
import { mendsFirst } from '../../wish/firstMending'
import type { Suit } from '../suit'
import { ALL, type Garb } from '../suit.constants'
import { PLACES, type Earned, type MaskPlace } from './offer.constants'

/* What he is offered is drawn from his universe and from what can be had at his star. */
type Drawn = Pick<Suit, 'seed' | 'reach'>

/* Which piece comes first: the drawn one, or the other where only that can be had. */
export function firstOf({ seed, reach: { places, people } }: Drawn): Garb {
  const mask = hash(seed, 811) < 0.5
  return (mask ? places.length > 0 || !people : !people && places.length > 0) ? 'mask' : 'cloak'
}

/* Where the mask lies: the drawn place, or another where there is none such. */
export function placeOf({ seed, reach: { places } }: Drawn): MaskPlace {
  const own = PLACES[Math.floor(hash(seed, 813) * PLACES.length)]
  return places.length === 0 || places.includes(own) ? own : places[Math.floor(hash(seed, 815) * places.length)]
}

export const earnsBy = (seed: number): Earned => (hash(seed, 817) < 0.6 ? 'gift' : 'saved')

/* He has not got it and may: not before his first mending is done, and the second only when he has the first or has been at another star. */
export const offered = ({ needs, finds: { lore } }: Pick<Bench, 'needs' | 'finds'>, suit: Suit, garb: Garb): boolean =>
  !suit.owns(garb) && !mendsFirst(lore, needs) && (firstOf(suit) === garb || lore.times('leap') > 0 || ALL.some((k) => k !== garb && suit.owns(k)))

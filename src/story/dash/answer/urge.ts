import type { Need, Needs } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import { GIVES } from '../../hands/hands.constants'
import type { Load } from '../../hands/things/load'
import type { Lore } from '../../lore/lore'
import { ANSWER } from './answer.constants'

/* What he has in his hands helps it. */
export const fills = (bears: Load | null, need: Need): boolean => (need === 'hull' ? bears === 'iron' : bears !== null && bears in GIVES && GIVES[bears as keyof typeof GIVES][need] > 0)

/* Below that much a tank speaks by itself: until she first stood on a ground only when it is all but empty. */
export const lineOf = (lore: Lore): number => (lore.times('land') > 0 ? ANSWER.low : ANSWER.bare)

/* Whether it may speak by itself: her hull too not before the first ground. */
export const urgesOf = (n: Needs, lore: Lore, need: Need): boolean => (need === 'hull' ? lore.times('land') > 0 && PARTS.some((k) => n.hurt(k)) : n[need] < lineOf(lore))

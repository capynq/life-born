import { PARTS } from '../flight/ship.constants'
import type { Needs } from '../flight/needs'
import type { Lore } from '../lore/lore'

/* His first mending goes before water and sun: until all of her is whole or he has left that first ground, whichever comes first. `hurt`: a part of hers still is. */
export const isFirstMending = (times: (act: string) => number, hurt: boolean): boolean => hurt && times('rise') === 0

export const mendsFirst = (lore: Pick<Lore, 'times'>, needs: Pick<Needs, 'hurt'>): boolean => isFirstMending((act) => lore.times(act), PARTS.some((k) => needs.hurt(k)))

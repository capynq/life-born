import { Kind } from '../sim/bodies'
import type { SunIndex } from '../systems/pairStars'
import type { CloseUp } from './closeUp'
import type { SelectionControl } from './selectionControl'

/* Which star of a pair the card, its row of pictures and the breadcrumb speak of (LB-137): the chosen one, or in the close-up of a whole pair the one on screen; null for the pair. */
export function shownSun(selector: Pick<SelectionControl, 'sun' | 'sunChosen' | 'self' | 'planet'>, closeUp: Pick<CloseUp, 'closeShown'>): SunIndex | null {
  if (selector.planet !== null) {
    return null
  }
  return selector.sunChosen || (selector.self && closeUp.closeShown()) ? selector.sun : null
}

/* A star of a pair, or one with a people, keeps its own picture on the card in its close-up, so which star it is shows. */
export function keepsPicture(kind: number, paired: boolean, peopled: boolean): boolean {
  return paired || (kind === Kind.Star && peopled)
}

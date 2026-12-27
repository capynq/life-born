import type { Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import type { Load } from '../../hands/things/load'
import type { Asked } from './answers'
import { ANSWER } from './answer.constants'
import { fills } from './urge'

export interface Hands {
  /* The parts a plate lies on, not welded yet. */
  set?: readonly Part[]
  bears?: Load | null
}

/* What she wants most now, or null where nothing is low: air and fuel before her hull, and of its parts one with a plate `set` on it and not welded, else the worst. What he `bears` the help for is silent, and her hull as long as his hands are full. */
export function wantOf(needs: Needs, { set = [], bears = null }: Hands = {}): Asked | null {
  const { parts } = needs
  const low = (['air', 'fuel'] as const).filter((k) => needs[k] < ANSWER.low && !fills(bears, k)).sort((a, b) => needs[a] - needs[b])
  if (low.length > 0) {
    return { of: low[0], part: null }
  }
  if (bears !== null) {
    return null
  }
  const hurt = PARTS.filter((k) => needs.hurt(k))
  const weld = hurt.find((k) => set.includes(k))
  const part = weld ?? hurt.reduce<Part | null>((worst, k) => (worst === null || parts[k] < parts[worst] ? k : worst), null)
  return part === null ? null : { of: 'hull', part, ...(weld === undefined ? {} : { weld: true }) }
}

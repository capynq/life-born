import type { Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import type { Asked } from './answers'
import { ANSWER } from './answer.constants'

/* What she wants most now, or null where nothing is low: air and fuel before her hull, and of its parts one with a plate `set` on it and not welded, else the worst. */
export function wantOf(needs: Needs, set: readonly Part[] = []): Asked | null {
  const { air, fuel, parts } = needs
  if (Math.min(air, fuel) < ANSWER.low) {
    return { of: air <= fuel ? 'air' : 'fuel', part: null }
  }
  const hurt = PARTS.filter((k) => needs.hurt(k))
  const weld = hurt.find((k) => set.includes(k))
  const part = weld ?? hurt.reduce<Part | null>((worst, k) => (worst === null || parts[k] < parts[worst] ? k : worst), null)
  return part === null ? null : { of: 'hull', part, ...(weld === undefined ? {} : { weld: true }) }
}

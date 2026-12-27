import type { Needs } from '../flight/needs'
import { PARTS, SOUND, SPARE } from '../flight/ship.constants'

/* What a dead station gave that she has no need of yet: it stays with her until she has. */
export type Spare = 'heart' | 'kit'

/* It would do her good just now. */
export function helps(is: Spare, { fuel, air, parts }: Pick<Needs, 'fuel' | 'air' | 'parts'>): boolean {
  return is === 'heart' ? fuel < SPARE.full || air < SPARE.full : PARTS.some((k) => parts[k] < SOUND)
}

/* She is in such want that it is time for it. */
export function calls(is: Spare, { fuel, air, parts }: Pick<Needs, 'fuel' | 'air' | 'parts'>): boolean {
  return is === 'heart' ? fuel < SPARE.empty || air < SPARE.empty : PARTS.some((k) => parts[k] < SPARE.broken)
}

/* All that it does. */
export function spend(is: Spare, needs: Needs): void {
  if (is === 'heart') {
    needs.give({ air: 1, fuel: 1 })
    return
  }
  for (const part of PARTS) {
    needs.mend(part, 1, 1)
  }
}

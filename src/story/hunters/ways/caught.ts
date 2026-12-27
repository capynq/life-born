import type { Hands } from '../../hands/hands'
import { felled } from '../../rod/felled'
import { CAUGHT } from '../hunters.constants'

/* What a leap that caught him does to him. All of it is here: whatever hurts him more one day belongs in this one place. */
export function caught(hands: Hands): void {
  const { bench: { needs }, loose } = hands
  loose.dust(hands.bench.pilot, 9)
  felled(hands, CAUGHT.lies)
  if (needs.air > CAUGHT.least) {
    needs.air = Math.max(CAUGHT.least, needs.air - CAUGHT.air)
  }
}

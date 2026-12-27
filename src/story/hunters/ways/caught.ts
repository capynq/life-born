import type { Hands } from '../../hands/hands'
import { blow } from '../../hurt/blow'
import { HARD } from '../../hurt/hurt.constants'
import { felled } from '../../rod/felled'
import { CAUGHT } from '../hunters.constants'

/* What a leap that caught him does to him. */
export function caught(hands: Hands): void {
  const { bench: { needs }, loose } = hands
  loose.dust(hands.bench.pilot, 9)
  const fell = felled(hands, CAUGHT.lies)
  blow(hands, 'leap', HARD.leap, fell)
  if (needs.air > CAUGHT.least) {
    needs.air = Math.max(CAUGHT.least, needs.air - CAUGHT.air)
  }
}

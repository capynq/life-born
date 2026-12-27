import { mix } from '../base/math'
import type { Hands } from '../hands/hands'
import { FELLED } from './rod.constants'

/* It goes through him: he falls, and what he bears falls from his arms. */
export function felled(hands: Hands, much: number): void {
  const { pilot } = hands.bench
  hands.drop()
  if (hands.held.item !== null) {
    hands.lay()
  }
  pilot.stop()
  pilot.goal = null
  if (!pilot.sits) {
    pilot.down = Math.max(pilot.down, mix(FELLED.least, FELLED.most, much))
  }
}

/* True while he lies there: neither legs nor hands do anything. In the air he comes down first. */
export function lies(dt: number, hands: Hands): boolean {
  const { pilot } = hands.bench
  if (pilot.down <= 0 || pilot.aloft || pilot.climb > 0) {
    return false
  }
  pilot.down = Math.max(0, pilot.down - dt)
  pilot.heave = 0.5 + 0.5 * Math.sin(pilot.down * 9)
  pilot.stop()
  hands.ride(dt)
  return true
}

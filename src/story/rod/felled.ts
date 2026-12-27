import { mix } from '../base/math'
import type { Hands } from '../hands/hands'
import type { Thing } from '../hands/things/load'
import { FELLED } from './rod.constants'

/* What he bears falls from his arms: the thing as it lies there now, or null. */
export function lets(hands: Hands): Thing | null {
  const { things } = hands.bench.yard
  const n = things.length
  hands.drop()
  if (hands.held.item !== null) {
    hands.lay()
  }
  return things[n] ?? null
}

/* It goes through him: he falls, and so does what he bears, which comes back. */
export function felled(hands: Hands, much: number): Thing | null {
  const { pilot } = hands.bench
  const fell = lets(hands)
  pilot.stop()
  pilot.goal = null
  if (!pilot.sits) {
    pilot.down = Math.max(pilot.down, mix(FELLED.least, FELLED.most, much))
  }
  return fell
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

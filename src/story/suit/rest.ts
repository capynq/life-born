import type { Hands } from '../hands/hands'
import { windOf } from './cloak/wind'
import { laysMask } from './offer/found'
import { LAID } from './offer/offer.constants'

/* What his pieces do whether he is there or not: the cloth hangs in the wind or bears him, and where one lies is kept. */
export function stepSuit(dt: number, h: Hands): void {
  const { gear: { suit }, bench: { pilot, yard, here }, t } = h
  suit.step(dt)
  pilot.suit = suit
  if (yard.key !== null) {
    suit.notes(yard.key, yard.things)
  }
  suit.air = here.ground?.airless === false && yard.key !== null
  suit.wind = suit.air && yard.key !== null ? windOf(yard.key.spot, t, suit.storm) : { x: 0, y: 0 }
  if (suit.wears('cloak')) {
    suit.drape.step(dt, suit.wind.x - pilot.vx, suit.wind.y - pilot.vy, suit.sailing && pilot.aloft, suit.calm)
  }
  suit.sailing = false
  if (Math.floor(t / LAID.asks) !== Math.floor((t - dt) / LAID.asks)) {
    laysMask(h)
  }
}

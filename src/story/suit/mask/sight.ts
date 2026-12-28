import { mix, type RGB } from '../../base/math'
import type { Suit } from '../suit'
import { SIGHT } from './mask.constants'

/* The night through the eyes of the mask: brighter, green, and in few colours. */
export function sightOf(suit: Suit, tint: RGB, dark: number): { readonly tint: RGB; readonly few: number } {
  if (!suit.wears('mask') || dark <= 0) {
    return { tint, few: 0 }
  }
  const by = (k: 0 | 1 | 2): number => mix(tint[k], SIGHT.tint[k], dark)
  return { tint: [by(0), by(1), by(2)], few: dark > SIGHT.from ? SIGHT.few : 0 }
}

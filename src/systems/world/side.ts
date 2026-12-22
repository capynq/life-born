import { WAR_KIND } from './config'
import type { WorldState } from './types'

/* The side that opened a war: a civil war's rebel (b), else the more aggressive country (a on a tie). The model keeps no other notion of attacking: once the war is on, both sides press along the front. */
export function attackerOf(s: WorldState, a: number, b: number, kind: number): number {
  return kind === WAR_KIND.civil || s.countries[b].aggr > s.countries[a].aggr ? b : a
}

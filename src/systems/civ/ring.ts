import { STAGE, SWARM } from './config'
import { PATTERN } from './patterns'
import type { Civ } from './types'

/* The home world's ring (design 11.3): 0 to 1 over ringMyr after the leap, twice as fast for an inward civ, standing still in a dark age. The model banks it at every change of stage and pattern, so between keys it is a closed form of the civ's row. */
function ringPerYear(civ: Civ): number {
  if (civ.stage !== STAGE.starfaring && civ.stage !== STAGE.inward) {
    return 0
  }
  if (civ.pattern === PATTERN.darkAge) {
    return 0
  }
  return (civ.stage === STAGE.inward ? SWARM.ringInward : 1) / (SWARM.ringMyr * 1e6)
}

/* The ring at `year` from the banked value, never written. */
export function ringOf(civ: Civ, year: number): number {
  const ring = civ.ring + Math.max(0, year - civ.ringAt) * ringPerYear(civ)
  return ring > 1 ? 1 : ring
}

/* Brings the banked ring up to `year` under the stage and pattern about to change; call before the change. */
export function bankRing(civ: Civ, year: number): void {
  civ.ring = ringOf(civ, year)
  civ.ringAt = Math.max(civ.ringAt, year)
}

/* The station dots on low orbits: a twelfth of the ring each. */
export function habitatsOf(ring: number): number {
  return Math.floor(ring * SWARM.habitats)
}

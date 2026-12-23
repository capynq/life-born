import type { PlanetSpec, SystemSpec } from '../../systems/types'
import { RAMP } from '../palette'
import { growStep, twinkleWave } from '../starTime'
import { GROW_STEPS, STREAMERS_FROM } from '../star.constants'
import { FLARE, VENT } from './living.constants'

/* What lies about a world that shows on it. */
export interface Around {
  /* Its star, whose flares are felt; -1 for none. */
  starId: number
  /* A star that burns still blows; a white dwarf or none does not. */
  alive: boolean
  belt: boolean
  /* Whether a heavier neighbour close by, near the star, kneads it. */
  squeezed: boolean
}

/* A world by itself, in the labs and the pictures that know of no system. */
export const ALONE: Around = { starId: -1, alive: true, belt: false, squeezed: false }

/* A world adrift. */
export const ADRIFT: Around = { starId: -1, alive: false, belt: false, squeezed: false }

export function aroundOf(starId: number, alive: boolean, spec: SystemSpec, own: PlanetSpec): Around {
  const squeezed = own.x < VENT.tidalWithinX && spec.planets.some((p) => p !== own && p.massEarth > own.massEarth * VENT.tidalHeavier && Math.max(p.x / own.x, own.x / p.x) < VENT.tidal)
  return { starId, alive, belt: spec.belts.some((b) => b.kind === 'asteroid'), squeezed }
}

/* How far a flare of the star is felt now: the cooler stars flare on the map at the crest of their twinkle (stars.ts), and what they throw off is felt for some time after. */
export function flareAt(starId: number, tone: number, wallS: number): number {
  if (starId < 0 || Number.isNaN(wallS) || tone * (RAMP.star.length - 1) > STREAMERS_FROM) {
    return 0
  }
  let felt = 0
  for (let k = 0; k < FLARE.felt; k++) {
    felt = Math.max(felt, (growStep(twinkleWave(starId, wallS - k * FLARE.stepS)) / GROW_STEPS) * (1 - k / FLARE.felt))
  }
  return felt
}

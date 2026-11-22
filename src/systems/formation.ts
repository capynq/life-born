import { hash32 } from '../sim/rng'
import type { PlanetSpec } from './types'

export const GIANT_WINDOW: readonly [number, number] = [0.36, 3.6]
export const ROCKY_WINDOW: readonly [number, number] = [3.6, 36]
export const FORMATION_MAX = ROCKY_WINDOW[1]
export const NEVER_SHIFT = 8
export const FORMING_BITS = 8

/* Johnson & Li (2012): planetesimals, and so rocky worlds, form only above a critical [Fe/H] of -1.5 + log10(a / 1 AU). The radius is clamped at the generator's rocky edge (x = 1, 2.7 AU), so the outermost rocky slot, every icy slot and every giant core need the same 10^-1.07 = 0.085 Z☉. */
export const ROCKY_FEH_1AU = -1.5
export const ROCKY_CLAMP_AU = 2.7
export const ROCKY_FULL_Z = Math.pow(10, ROCKY_FEH_1AU) * ROCKY_CLAMP_AU

const FORMATION_SALT = 0x4f726d
const UINT32_SCALE = 1 / 4294967296

export function isGiant(planet: Pick<PlanetSpec, 'composition'>): boolean {
  return planet.composition === 'gasGiant' || planet.composition === 'iceGiant'
}

/* Game seconds after the star's birth at which this slot appears. Giants draw log-uniform in the giant window, every other world in the rocky one. */
export function formsAt(worldSeed: number, sysId: number, planet: Pick<PlanetSpec, 'index' | 'composition'>): number {
  const window = isGiant(planet) ? GIANT_WINDOW : ROCKY_WINDOW
  const u = hash32(hash32(hash32(worldSeed, sysId), planet.index), FORMATION_SALT) * UINT32_SCALE
  return window[0] * Math.pow(window[1] / window[0], u)
}

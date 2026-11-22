import { hash32 } from '../sim/rng'
import { AU_PER_X } from './constants'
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

/* The critical [Fe/H] of a slot is jittered by up to this many dex, and a giant's chance falls by 10^(GIANT_BETA [Fe/H]) below solar (β = 1, ten times rarer per dex, as the owner chose; Fischer & Valenti fit 2). */
export const ROCKY_JITTER_DEX = 0.25
export const GIANT_BETA = 1

const FORMATION_SALT = 0x4f726d
const CORE_SALT = 0x4d6574
const GIANT_SALT = 0x476961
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

function slotDraw(worldSeed: number, sysId: number, index: number, salt: number): number {
  return hash32(hash32(hash32(worldSeed, sysId), index), salt) * UINT32_SCALE
}

/* Whether a slot forms around a star born at zRel = Z/Z☉ (the LB-63 planet rule). Every slot needs solids above the jittered Johnson & Li threshold at its clamped radius; a giant also needs its draw under 10^(β [Fe/H]), capped at 1, so the generator's giant rate stands for solar Z and richer stars gain none. A star with no metals forms nothing. */
export function formsWith(worldSeed: number, sysId: number, planet: Pick<PlanetSpec, 'index' | 'composition' | 'x'>, zRel: number): boolean {
  if (!(zRel > 0)) {
    return false
  }
  const feh = Math.log10(zRel)
  const aAU = Math.min(planet.x * AU_PER_X, ROCKY_CLAMP_AU)
  const jitter = ROCKY_JITTER_DEX * (2 * slotDraw(worldSeed, sysId, planet.index, CORE_SALT) - 1)
  if (feh < ROCKY_FEH_1AU + Math.log10(aAU) + jitter) {
    return false
  }
  return !isGiant(planet) || slotDraw(worldSeed, sysId, planet.index, GIANT_SALT) < Math.min(1, Math.pow(10, GIANT_BETA * feh))
}

/* A bit per slot that never forms for this metallicity. */
export function barrenMask(worldSeed: number, sysId: number, planets: readonly Pick<PlanetSpec, 'index' | 'composition' | 'x'>[], zRel: number): number {
  let bits = 0
  for (const planet of planets) {
    if (planet.index < 32 && !formsWith(worldSeed, sysId, planet, zRel)) {
      bits |= 1 << planet.index
    }
  }
  return bits >>> 0
}

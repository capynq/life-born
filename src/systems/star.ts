import type { StarLight } from './types'

import { AU_PER_X } from './constants'

export const GAME_MASS_PER_SUN = 12
const SUN_MASS_MIN = 0.08
const SUN_MASS_MAX = 60
const LUM_EXPONENT = 3.5
const HZ_INNER_FACTOR = 0.95
const HZ_OUTER_FACTOR = 1.37

export function starLight(gameMass: number): StarLight {
  const sun = Math.min(SUN_MASS_MAX, Math.max(SUN_MASS_MIN, gameMass / GAME_MASS_PER_SUN))
  const lum = Math.pow(sun, LUM_EXPONENT)
  const root = Math.sqrt(lum)
  const frostAU = AU_PER_X * root
  const hzInnerAU = HZ_INNER_FACTOR * root
  const hzOuterAU = HZ_OUTER_FACTOR * root
  return {
    lum,
    frostAU,
    hzInnerAU,
    hzOuterAU,
    frostX: frostAU / AU_PER_X,
    hzInnerX: hzInnerAU / AU_PER_X,
    hzOuterX: hzOuterAU / AU_PER_X,
  }
}

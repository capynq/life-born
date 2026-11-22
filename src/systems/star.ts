import { STELLAR } from '../config'
import type { StarLight } from './types'

import { AU_PER_X } from './constants'

export const GAME_MASS_PER_SUN = 12
const SUN_LIFETIME_YEARS = 1e10
export const YEARS_PER_GAME_SECOND = SUN_LIFETIME_YEARS / STELLAR.tauRef
const COLOUR_SUNS_MIN = 0.1
const COLOUR_SUNS_MAX = 3
const SUN_MASS_MIN = 0.08
const SUN_MASS_MAX = 60
const LUM_EXPONENT = 3.5
const HZ_INNER_FACTOR = 0.95
const HZ_OUTER_FACTOR = 1.37

export function gameSecondsOfYears(years: number): number {
  return years / YEARS_PER_GAME_SECOND
}

export function lifetimeOfMass(gameMass: number): number {
  return Math.max(STELLAR.minLifetime, STELLAR.tauRef * Math.pow(gameMass / STELLAR.massRef, -STELLAR.exponent))
}

export function starLifetimeYears(gameMass: number): number {
  return lifetimeOfMass(gameMass) * YEARS_PER_GAME_SECOND
}

/* The star's size and colour in suns, capped at 3 so giants and the brightest mains share one look; luminosity keeps its own wider clamp in starLight. */
export function colourSuns(gameMass: number): number {
  return Math.min(COLOUR_SUNS_MAX, Math.max(COLOUR_SUNS_MIN, gameMass / GAME_MASS_PER_SUN))
}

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

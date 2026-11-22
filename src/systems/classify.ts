import {
  AU_PER_X,
  BARREN_MASS,
  FROZEN_K,
  GREENHOUSE_BOOST_K,
  GREENHOUSE_HZ_LOW,
  GREENHOUSE_RAMP,
  GREENHOUSE_MASS,
  LAVA_K,
  SUPER_EARTH_MASS,
  T_EQ_K,
} from './constants'
import { systemLight } from './binary'
import { GAME_MASS_PER_SUN, starLight } from './star'
import type { PlanetClass, PlanetSpec, PlanetState, StarLight } from './types'

const LIGHT_BASE = starLight(GAME_MASS_PER_SUN)

export function planetState(p: PlanetSpec, gameMass: number): PlanetState {
  return planetStateFromLight(p, systemLight(gameMass, 0, 'wide', 'single'))
}

export function planetStateFromLight(p: PlanetSpec, lum: number): PlanetState {
  return planetStateFor(p, lightOfLum(lum))
}

export function lightOfLum(lum: number): StarLight {
  const root = Math.sqrt(lum)
  const frostAU = LIGHT_BASE.frostAU * root
  const hzInnerAU = LIGHT_BASE.hzInnerAU * root
  const hzOuterAU = LIGHT_BASE.hzOuterAU * root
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

export function planetStateFor(p: PlanetSpec, light: StarLight): PlanetState {
  const aAU = p.x * AU_PER_X
  const eqK = (T_EQ_K * Math.pow(light.lum, 0.25)) / Math.sqrt(aAU)
  const inHabitableZone = aAU >= light.hzInnerAU && aAU <= light.hzOuterAU
  const cls = classify(p, eqK, aAU, inHabitableZone, light.hzInnerAU)
  const tempK = cls === 'greenhouse' ? eqK + GREENHOUSE_BOOST_K * greenhouseShare(aAU, light.hzInnerAU) : eqK
  return { aAU, tempK, cls, inHabitableZone }
}

/* The runaway greenhouse comes on over the inner fifth of the way in from the zone edge, so a brightening star warms the world by degrees and not in one step. */
function greenhouseShare(aAU: number, hzInnerAU: number): number {
  const t = Math.min(1, Math.max(0, (1 - aAU / hzInnerAU) / GREENHOUSE_RAMP))
  return t * t * (3 - 2 * t)
}

function classify(p: PlanetSpec, tempK: number, aAU: number, inZone: boolean, hzInnerAU: number): PlanetClass {
  if (p.composition === 'gasGiant') {
    return 'gas-giant'
  }
  if (p.composition === 'iceGiant') {
    return 'ice-giant'
  }
  if (p.composition === 'icy') {
    return inZone && p.wet ? 'ocean' : 'frozen'
  }
  if (p.wet && p.massEarth >= GREENHOUSE_MASS && aAU < hzInnerAU && aAU > GREENHOUSE_HZ_LOW * hzInnerAU) {
    return 'greenhouse'
  }
  if (tempK > LAVA_K) {
    return 'lava'
  }
  if (p.massEarth < BARREN_MASS) {
    return 'barren'
  }
  if (aAU < hzInnerAU) {
    return 'desert'
  }
  if (inZone) {
    if (!p.wet) {
      return 'desert'
    }
    return p.massEarth > SUPER_EARTH_MASS ? 'ocean' : 'temperate'
  }
  if (tempK < FROZEN_K) {
    return 'frozen'
  }
  if (p.massEarth > SUPER_EARTH_MASS) {
    return 'super-earth'
  }
  return 'desert'
}

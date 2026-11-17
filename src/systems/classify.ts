import {
  AU_PER_X,
  BARREN_MASS,
  FROZEN_K,
  GREENHOUSE_BOOST_K,
  GREENHOUSE_HZ_LOW,
  GREENHOUSE_MASS,
  LAVA_K,
  SUPER_EARTH_MASS,
  T_EQ_K,
} from './constants'
import { starLight } from './star'
import type { PlanetClass, PlanetSpec, PlanetState, StarLight } from './types'

export function planetState(p: PlanetSpec, gameMass: number): PlanetState {
  return planetStateFor(p, starLight(gameMass))
}

export function planetStateFor(p: PlanetSpec, light: StarLight): PlanetState {
  const aAU = p.x * AU_PER_X
  const eqK = (T_EQ_K * Math.pow(light.lum, 0.25)) / Math.sqrt(aAU)
  const inHabitableZone = aAU >= light.hzInnerAU && aAU <= light.hzOuterAU
  const cls = classify(p, eqK, aAU, inHabitableZone, light.hzInnerAU)
  const tempK = cls === 'greenhouse' ? eqK + GREENHOUSE_BOOST_K : eqK
  return { aAU, tempK, cls, inHabitableZone }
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

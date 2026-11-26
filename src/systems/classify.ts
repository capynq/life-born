import {
  AU_PER_X,
  BARREN_MASS,
  FROZEN_K,
  GREENHOUSE_BOOST_K,
  GREENHOUSE_HZ_LOW,
  GREENHOUSE_RAMP,
  GREENHOUSE_MASS,
  ICY_OCEAN_MASS,
  LAVA_K,
  LOCK_AU_SUN,
  LOCK_ECC,
  LOCKED_AIR_MASS,
  SUPER_EARTH_MASS,
  T_EQ_K,
} from './constants'
import { systemLight } from './binary'
import { GAME_MASS_PER_SUN, starLight } from './star'
import type { PlanetClass, PlanetLock, PlanetSpec, PlanetState, StarLight } from './types'

const LIGHT_BASE = starLight(GAME_MASS_PER_SUN)
const LOCK_LUM_EXPONENT = 1 / 10.5

export function planetState(p: PlanetSpec, gameMass: number): PlanetState {
  return planetStateFromLight(p, systemLight(gameMass, 0, 'wide', 'single'))
}

export function planetStateFromLight(p: PlanetSpec, lum: number): PlanetState {
  return planetStateFor(p, lightOfLum(lum))
}

export function lightOfLum(lum: number): StarLight {
  const root = Math.sqrt(lum)
  const frostAU = LIGHT_BASE.frostAU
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

/* A nudged world (`flux`) is warmed and zoned at its light's distance aC; tides and the orbit it reports keep the true one. */
export function planetStateFor(p: PlanetSpec, light: StarLight): PlanetState {
  const aAU = p.x * AU_PER_X
  const aC = p.flux === undefined ? aAU : aAU / Math.sqrt(p.flux)
  const eqK = (T_EQ_K * Math.pow(light.lum, 0.25)) / Math.sqrt(aC)
  const inHabitableZone = aC >= light.hzInnerAU && aC <= light.hzOuterAU
  const cls = classify(p, eqK, aC, inHabitableZone, light)
  const tempK = cls === 'greenhouse' ? eqK + GREENHOUSE_BOOST_K * greenhouseShare(aC, light.hzInnerAU) : eqK
  const lock = lockOf(p, aAU, light.lum)
  return { aAU, tempK, cls, inHabitableZone, lock, nightFrozen: lock === 'locked' && p.massEarth < LOCKED_AIR_MASS }
}

/* Tides lock a world within a radius that grows with the cube root of its host's mass (Mercury's 3:2 lock at 0.39 AU, every red dwarf zone world locked). The host's mass comes back from its light, L = M^3.5. An eccentric orbit settles into the 3:2 resonance, as Mercury did, not a 1:1 lock. */
export function lockOf(p: Pick<PlanetSpec, 'e'>, aAU: number, lum: number): PlanetLock {
  if (!(aAU < LOCK_AU_SUN * Math.pow(lum, LOCK_LUM_EXPONENT))) {
    return 'free'
  }
  return p.e >= LOCK_ECC ? 'resonant' : 'locked'
}

/* The runaway greenhouse comes on over the inner fifth of the way in from the zone edge, so a brightening star warms the world by degrees and not in one step. */
function greenhouseShare(aAU: number, hzInnerAU: number): number {
  const t = Math.min(1, Math.max(0, (1 - aAU / hzInnerAU) / GREENHOUSE_RAMP))
  return t * t * (3 - 2 * t)
}

/* Giants, sub-Neptunes and hot Jupiters have no surface and keep their kind at any temperature. A world whose air impacts wore away is lava if hot, else barren. A wet world of half an Earth mass or more beyond the zone's cold edge keeps liquid water under its ice shell from its own heat: an icy ocean world. An icy world inside the zone's hot edge has lost its ice and reads like rock. */
function classify(p: PlanetSpec, tempK: number, aAU: number, inZone: boolean, light: StarLight): PlanetClass {
  if (p.composition === 'gasGiant') {
    return 'gas-giant'
  }
  if (p.composition === 'iceGiant') {
    return 'ice-giant'
  }
  if (p.composition === 'hotJupiter') {
    return 'hot-jupiter'
  }
  if (p.composition === 'subNeptune') {
    return 'sub-neptune'
  }
  if (p.bare === true) {
    return tempK > LAVA_K ? 'lava' : 'barren'
  }
  const hzInnerAU = light.hzInnerAU
  const subsurfaceOcean = p.wet && p.massEarth >= ICY_OCEAN_MASS && aAU > light.hzOuterAU
  if (p.composition === 'icy' && aAU >= hzInnerAU && p.massEarth >= BARREN_MASS) {
    if (p.wet && inZone) {
      return 'ocean'
    }
    return subsurfaceOcean ? 'icy-ocean' : 'frozen'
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
  if (subsurfaceOcean) {
    return 'icy-ocean'
  }
  if (tempK < FROZEN_K) {
    return 'frozen'
  }
  if (p.massEarth > SUPER_EARTH_MASS) {
    return 'super-earth'
  }
  return 'desert'
}

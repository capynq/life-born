import { TDE } from '../config'
import { drawnOrbitRadius } from './drawn'
import { planetPeriod } from './kepler'
import { keepsPlanet, orbitOf, PAIR_STAGE_CODE, regimeOf, stableRange, systemLight, type PairOrbit, type PairStageLabel, type Regime } from './binary'
import { AU_PER_X, ORBIT_CACHE_CAP } from './constants'
import { GAME_MASS_PER_SUN, starLight } from './star'
import type { PlanetSpec } from './types'

export interface PairDisplay {
  regime: Regime
  stage: PairStageLabel
  mA: number
  mB: number
  sep: number
  lum: number
  lightMass: number
  a0: number
  e: number
  omega: number
  m0: number
}

const LUM_EXPONENT = 3.5
const COMPANION_GAIN = 1e4
const STAGE_BY_CODE: readonly PairStageLabel[] = (Object.keys(PAIR_STAGE_CODE) as PairStageLabel[]).sort(
  (a, b) => PAIR_STAGE_CODE[a] - PAIR_STAGE_CODE[b],
)

export function stageOfCode(code: number): PairStageLabel {
  return STAGE_BY_CODE[code] ?? 'pair'
}

/* Whether A has died and B is the living star whose fuel the pair body carries. */
export function livingIsB(pair: PairDisplay): boolean {
  return pair.stage === 'wdStar' || pair.stage === 'accreting'
}

/* The living star whose fuel the pair body carries: A until it dies, then B. */
export function primaryMassOf(pair: PairDisplay): number {
  return livingIsB(pair) ? pair.mB : pair.mA
}

/* The mass the TURNS row of a card reads: the body's own, or the living star's when the body is a pair. */
export function turningMassOf(bodyMass: number, pair: PairDisplay | null): number {
  return pair === null ? bodyMass : primaryMassOf(pair)
}

export function equivalentMass(lum: number): number {
  return GAME_MASS_PER_SUN * Math.pow(lum, 1 / LUM_EXPONENT)
}

interface OrbitEntry {
  seed: number
  regime: Regime
  orbit: PairOrbit
}

const orbitCache = new Map<number, OrbitEntry>()

function cachedOrbit(seed: number, starId: number): OrbitEntry {
  const hit = orbitCache.get(starId)
  if (hit !== undefined && hit.seed === seed) {
    return hit
  }
  const entry = { seed, regime: regimeOf(seed, starId), orbit: orbitOf(seed, starId) }
  orbitCache.set(starId, entry)
  if (orbitCache.size > ORBIT_CACHE_CAP) {
    const oldest = orbitCache.keys().next().value
    if (oldest !== undefined) {
      orbitCache.delete(oldest)
    }
  }
  return entry
}

export function pairDisplayOf(seed: number, starId: number, code: number, mA: number, mB: number, sep: number): PairDisplay | null {
  if (!(code > 0)) {
    return null
  }
  const stage = stageOfCode(code)
  const { regime, orbit } = cachedOrbit(seed, starId)
  const lum = systemLight(mA, mB, regime, stage)
  return {
    regime,
    stage,
    mA,
    mB,
    sep,
    lum,
    lightMass: equivalentMass(lum),
    a0: orbit.a0,
    e: orbit.e,
    omega: orbit.omega,
    m0: orbit.m0,
  }
}

export interface PairColumns {
  pairStage?: ArrayLike<number> | undefined
  pairMassA?: ArrayLike<number> | undefined
  pairMassB?: ArrayLike<number> | undefined
  pairSep?: ArrayLike<number> | undefined
}

export function pairAt(seed: number, view: PairColumns, index: number, starId: number): PairDisplay | null {
  if (view.pairStage === undefined || !(view.pairStage[index] > 0)) {
    return null
  }
  return pairDisplayOf(seed, starId, view.pairStage[index], view.pairMassA?.[index] ?? 0, view.pairMassB?.[index] ?? 0, view.pairSep?.[index] ?? 0)
}

export function lightMassAt(seed: number, view: PairColumns, index: number, starId: number, bodyMass: number): number {
  const pair = pairAt(seed, view, index, starId)
  return pair === null ? bodyMass : pair.lightMass
}

export function pairKeepsPlanet(pair: PairDisplay, p: PlanetSpec): boolean {
  return keepsPlanet(stableRange(pair.a0, pair.e, pair.regime), p.x)
}

export function companionRadius(pair: PairDisplay): number {
  return drawnOrbitRadius(pair.a0)
}

export function companionStrength(pair: PairDisplay): number {
  const dAU = pair.a0 * AU_PER_X
  if (!(dAU > 0)) {
    return 0
  }
  return (COMPANION_GAIN * starLight(pair.mB).lum) / (dAU * dAU)
}

export function pairPeriod(pair: PairDisplay): number {
  return planetPeriod(pair.a0)
}

export function pairPhase(pair: PairDisplay, t: number): number {
  return pair.m0 + (2 * Math.PI * t) / pairPeriod(pair)
}

export function isDisruption(tidal: boolean | undefined, holeMass: number | undefined): boolean {
  if (tidal !== undefined) {
    return tidal
  }
  return holeMass !== undefined && holeMass < TDE.hillsMass
}

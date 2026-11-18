import { BINARY } from '../config'
import { hash32 } from '../sim/rng'
import { starLight } from './star'

export type Regime = 'close' | 'mid' | 'wide'
export type PairStage = 'pair' | 'commonEnvelope' | 'wdStar' | 'accreting'
export type PairStageLabel = PairStage | 'single'

export const PAIR_STAGE_CODE: Record<PairStageLabel, number> = {
  single: 0,
  pair: 1,
  commonEnvelope: 2,
  wdStar: 3,
  accreting: 4,
}

export interface SingleStar {
  binary: false
  mA: number
  mB: 0
}

export interface BinaryStar {
  binary: true
  regime: Regime
  mA: number
  mB: number
  q: number
  a0: number
  e: number
  omega: number
  m0: number
}

export type StarPair = SingleStar | BinaryStar

export interface PlanetRange {
  minX: number
  maxX: number
}

const TAU = 2 * Math.PI
const UNIT_SCALE = 4294967296
const NOVA_CORE_EXPONENT = 3

const SALT = {
  binary: 0x51a7,
  twin: 0x7e11,
  ratio: 0x2b3d,
  regime: 0x9c05,
  separation: 0x4f2a,
  eccentricity: 0x33c1,
  omega: 0x6d8e,
  anomaly: 0x1a9b,
} as const

function unitOf(seed: number, starId: number, salt: number): number {
  return hash32(seed, (starId ^ salt) >>> 0) / UNIT_SCALE
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

export function binaryFraction(mass: number): number {
  if (mass <= BINARY.fractionLowMass) {
    return BINARY.fractionLow
  }
  if (mass <= BINARY.fractionMidMass) {
    const t = (mass - BINARY.fractionLowMass) / (BINARY.fractionMidMass - BINARY.fractionLowMass)
    return lerp(BINARY.fractionLow, BINARY.fractionMid, t)
  }
  if (mass < BINARY.fractionHighMass) {
    const t = (mass - BINARY.fractionMidMass) / (BINARY.fractionHighMass - BINARY.fractionMidMass)
    return lerp(BINARY.fractionMid, BINARY.fractionHigh, t)
  }
  return BINARY.fractionHigh
}

export function isBinary(seed: number, starId: number, mass: number): boolean {
  return unitOf(seed, starId, SALT.binary) < binaryFraction(mass)
}

export function massRatioOf(seed: number, starId: number): number {
  if (unitOf(seed, starId, SALT.twin) < BINARY.twinFraction) {
    return 1
  }
  return lerp(BINARY.minMassRatio, 1, unitOf(seed, starId, SALT.ratio))
}

export function regimeOf(seed: number, starId: number): Regime {
  const u = unitOf(seed, starId, SALT.regime)
  if (u < BINARY.closeShare) {
    return 'close'
  }
  if (u < BINARY.closeShare + BINARY.midShare) {
    return 'mid'
  }
  return 'wide'
}

export interface PairOrbit {
  regime: Regime
  q: number
  a0: number
  e: number
  omega: number
  m0: number
}

export function orbitOf(seed: number, starId: number): PairOrbit {
  const q = massRatioOf(seed, starId)
  const regime = regimeOf(seed, starId)
  const range = BINARY.separation[regime]
  const a0 = range.min * Math.pow(range.max / range.min, unitOf(seed, starId, SALT.separation))
  const e = regime === 'close' ? 0 : BINARY.maxEccentricity * unitOf(seed, starId, SALT.eccentricity)
  return {
    regime,
    q,
    a0,
    e,
    omega: TAU * unitOf(seed, starId, SALT.omega),
    m0: TAU * unitOf(seed, starId, SALT.anomaly),
  }
}

export function pairOf(seed: number, starId: number, mass: number): StarPair {
  if (!isBinary(seed, starId, mass)) {
    return { binary: false, mA: mass, mB: 0 }
  }
  const orbit = orbitOf(seed, starId)
  return {
    binary: true,
    regime: orbit.regime,
    mA: mass / (1 + orbit.q),
    mB: (mass * orbit.q) / (1 + orbit.q),
    q: orbit.q,
    a0: orbit.a0,
    e: orbit.e,
    omega: orbit.omega,
    m0: orbit.m0,
  }
}

export function stableRange(a0: number, e: number, regime: Regime): PlanetRange {
  if (regime === 'close') {
    return { minX: BINARY.circumbinaryFactor * a0 * (1 + e), maxX: Infinity }
  }
  return { minX: 0, maxX: BINARY.sTypeFactor * a0 * (1 - e) }
}

export function keepsPlanet(range: PlanetRange, x: number): boolean {
  return x > range.minX && x < range.maxX
}

export function rocheLobe(a: number, mDonor: number, mAccretor: number): number {
  const q13 = Math.cbrt(mDonor / mAccretor)
  const q23 = q13 * q13
  return (a * 0.49 * q23) / (0.6 * q23 + Math.log(1 + q13))
}

export function systemLight(mA: number, mB: number, regime: Regime, stage: PairStageLabel): number {
  const primary = starLight(mA).lum
  if (stage === 'single' || regime !== 'close' || mB <= 0) {
    return primary
  }
  return primary + starLight(mB).lum
}

export function novaThreshold(core: number): number {
  return BINARY.shellRef * Math.pow(core / BINARY.chandra, -NOVA_CORE_EXPONENT)
}

import { CIV, STAGE } from './config'
import { effectOf, type PatternEffect, type PatternVars } from './patterns'
import type { Civ } from './types'

const CAP = CIV.use * CIV.storeMyr
const HOME_K = 0.7
const HOME_P = 0.5
const HOME_KYR = 1000
const HOME_T_KYR = 2000

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

export const STOCK_CAP = CAP
export const STOCK_SHORT = CIV.use * CIV.shortMyr
export const STOCK_START = CIV.use * CIV.stockStartMyr
export const VARS_HOME_P = HOME_P

/* Cover at the start and end of each home stage: the globe's lit share climbs with progress through the stage. */
function coverBase(stage: number, frac: number): number {
  switch (stage) {
    case STAGE.settled:
      return 0.02 + 0.13 * frac
    case STAGE.worldwide:
      return 0.15 + 0.3 * frac
    case STAGE.spacefaring:
      return 0.45 + 0.1 * frac
    case STAGE.starfaring:
    case STAGE.inward:
      return 0.55
    default:
      return 0
  }
}

export function stageFloor(stage: number): number {
  return coverBase(stage, 0)
}

/* Progress through the current home stage, 0 to 1, as a closed form of the banked years and the growth since. */
export function progressAt(civ: Civ, year: number): number {
  if (civ.need <= 0) {
    return 1
  }
  return Math.min(1, (civ.banked + Math.max(0, year - civ.bankedAt) * civ.growth) / civ.need)
}

function damageAt(civ: Civ, year: number): number {
  return civ.damage * Math.exp(-Math.max(0, year - civ.damageAt) / CIV.healYears)
}

/* The globe's lit share at any year between keys: a pure function of the civ's row, which the page can evaluate per frame. */
export function coverAt(civ: Civ, year: number): number {
  return coverBase(civ.stage, progressAt(civ, year)) * (1 - damageAt(civ, year))
}

/* A cover hit: the fraction `hit` of what is lit goes dark, on top of the damage still healing. */
export function hitCover(civ: Civ, year: number, hit: number): void {
  const left = (1 - damageAt(civ, year)) * (1 - hit)
  civ.damage = 1 - left
  civ.damageAt = year
  civ.C = coverAt(civ, year)
}

/* Home variables between keys: K and P relax toward their home levels over a kyr, T toward 0.1 + 0.4 C over two. */
export function driftHome(civ: Civ, year: number): void {
  const dt = Math.max(0, year - civ.varsAt)
  const f = 1 - Math.exp(-dt / HOME_KYR)
  civ.K = clamp01(civ.K + (HOME_K - civ.K) * f)
  civ.P = clamp01(civ.P + (HOME_P - civ.P) * f)
  civ.T = clamp01(civ.T + (0.1 + 0.4 * civ.C - civ.T) * (1 - Math.exp(-dt / HOME_T_KYR)))
  civ.C = coverAt(civ, year)
  civ.varsAt = year
}

/* A pattern's start jumps. */
export function applyStart(civ: Civ, e: PatternEffect): void {
  if (e.setK !== undefined) {
    civ.K = e.setK
  }
  if (e.scaleT !== undefined) {
    civ.T *= e.scaleT
  }
  civ.K = clamp01(civ.K + (e.addK ?? 0))
  civ.P = clamp01(civ.P + (e.addP ?? 0))
  civ.T = clamp01(civ.T + (e.addT ?? 0))
}

/* A23 plus the running pattern's rates, over dtMyr, from the light sums of the last interval. K moves toward 0.8 - 0.05 log2(lights / 8) at 0.1 per 100 Myr; T gains tGap log2(lights / 8) for core-versus-edge gaps; an inward civ's P relaxes to the home level, since it keeps no light economy. One exp per update. */
export function driftStar(civ: Civ, dtMyr: number, meanStock: number, shortShare: number): void {
  const e = effectOf(civ.pattern, civ.phase)
  const size = civ.lights > 8 ? CIV.kSize * Math.log2(civ.lights / 8) : 0
  const gap = CIV.kTarget - size - civ.K
  const toward = Math.sign(gap) * Math.min(Math.abs(gap), CIV.kRate * dtMyr)
  civ.K = clamp01(civ.K + toward + dtMyr * (e?.dK ?? 0))
  civ.T = clamp01(civ.T + dtMyr * (CIV.tShort * shortShare + CIV.tGap * Math.log2(Math.max(1, civ.lights / 8)) - CIV.tFall + (e?.dT ?? 0)))
  const target = civ.stage === STAGE.inward ? HOME_P : clamp01(meanStock / CAP)
  civ.P = clamp01(civ.P + (target - civ.P) * (1 - Math.exp(-dtMyr / CIV.pRelaxMyr)) + dtMyr * (e?.dP ?? 0))
  civ.R = reachOf(civ, e)
}

/* R: 2 P K (0.5 + drive) at rest, times the pattern's multiplier, or the pattern's set value (below 0 abandons). */
export function reachOf(civ: Civ, e: PatternEffect | null): number {
  if (e?.rSet !== undefined) {
    return e.rSet
  }
  const base = Math.min(4, 2 * civ.P * civ.K * (0.5 + civ.drive))
  return Math.min(4, base * (e?.rMul ?? 1))
}

export function patternVars(civ: Civ, linkShare: number, year: number): PatternVars {
  return {
    K: civ.K,
    P: civ.P,
    T: civ.T,
    C: civ.C,
    lights: civ.lights,
    linkShare,
    old: year - civ.stageYear >= CIV.oldMyr * 1e6,
    stage: civ.stage,
  }
}

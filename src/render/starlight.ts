import type { FinaleGrade, Rgb } from '../app/finaleTiming'
import { starLight } from '../systems/star'
import { Kind } from '../sim/bodies'
import { YEARS_PER_GAME_SECOND } from '../ui/timeScale'

export const STAR_FLOOR = 0.65
export const STAR_DEAD_BAND = 0.98
export const STAR_WARM = 0.04
export const STAR_TAU_S = 1e8 / YEARS_PER_GAME_SECOND

export interface LightSource {
  count: number
  kind: ArrayLike<number>
  mass: ArrayLike<number>
}

export function totalStarLight(source: LightSource | null): number {
  if (source === null) {
    return 0
  }
  let total = 0
  for (let i = 0; i < source.count; i++) {
    if (source.kind[i] === Kind.Star && source.mass[i] > 0) {
      total += starLight(source.mass[i]).lum
    }
  }
  return total
}

export function ageFactor(ratio: number): number {
  if (!(ratio < STAR_DEAD_BAND)) {
    return 1
  }
  const r = Math.min(1, Math.max(0, ratio))
  return STAR_FLOOR + (1 - STAR_FLOOR) * Math.sqrt(r)
}

export function ageTint(factor: number): Rgb | null {
  if (!(factor < 1)) {
    return null
  }
  return [Math.min(1, factor * (1 + STAR_WARM)), factor, factor * (1 - STAR_WARM)]
}

export function approach(shown: number, target: number, dtS: number, tauS: number): number {
  if (!(dtS > 0)) {
    return shown
  }
  return target + (shown - target) * Math.exp(-dtS / tauS)
}

export function combineGrade(finale: FinaleGrade | null, age: Rgb | null): FinaleGrade | null {
  if (age === null) {
    return finale
  }
  if (finale === null || finale.mult === null) {
    return { glow: finale?.glow ?? 1, mult: age }
  }
  const mult: Rgb = [Math.min(finale.mult[0], age[0]), Math.min(finale.mult[1], age[1]), Math.min(finale.mult[2], age[2])]
  return { glow: finale.glow, mult }
}

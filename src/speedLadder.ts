import { YEARS_PER_GAME_SECOND } from './systems/star'

export const DECADE_YEARS_PER_SECOND: readonly number[] = [1, 10, 100, 1_000, 10_000, 100_000]
export const MULTIPLIER_STOPS: readonly number[] = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64]

/* One stop is one rate in game-s of the world clock per wall second (1 = 2.78 Myr/s). The six decade stops below 0.25 are 1 yr/s to 100 kyr/s; the nine above are the old multipliers, unchanged, so every old saved speed is already a stop. */
export const SPEED_LADDER: readonly number[] = [...DECADE_YEARS_PER_SECOND.map((years) => years / YEARS_PER_GAME_SECOND), ...MULTIPLIER_STOPS]
export const MIN_SPEED = SPEED_LADDER[0]
export const MAX_SPEED = SPEED_LADDER[SPEED_LADDER.length - 1]
export const DEFAULT_SPEED = 1
export const CARRIER_SPEED = MULTIPLIER_STOPS[0]

export function yearsPerSecondOf(rate: number): number {
  return rate * YEARS_PER_GAME_SECOND
}

/* Distance ties go to the slower rung: strict comparison keeps the first (lowest) match. */
export function snapToRung(value: number): number {
  let best = SPEED_LADDER[0]
  for (const rung of SPEED_LADDER) {
    if (Math.abs(rung - value) < Math.abs(best - value)) {
      best = rung
    }
  }
  return best
}

export interface WireRate {
  speed: number
  scale: number
}

/* What the worker is told for a rate: its rate is speed x scale. From 0.25 up the speed is the rate and the scale 1, as ever; below it the speed stays at 0.25 and the scale carries the rest, so stepping down from 0.25x never overshoots while the worker eases the scale. */
export function wireOf(rate: number): WireRate {
  return rate >= CARRIER_SPEED ? { speed: rate, scale: 1 } : { speed: CARRIER_SPEED, scale: rate / CARRIER_SPEED }
}

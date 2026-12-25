import { clamp } from '../base/math'
import type { Needs } from '../flight/needs'
import { CLOCK, FUEL } from './jump.constants'

/* What is left in the tank after a leap so far. No tank is too empty for one. */
export function fuelAfter(fuel: number, units: number): number {
  return Math.max(Math.min(fuel, FUEL.keeps), fuel - FUEL.least - FUEL.far * clamp(units / FUEL.units))
}

/* How wide the fan on the old clock stands for a price in years. */
export const paceFor = (years: number): number => CLOCK.from + CLOCK.more * Math.sqrt(clamp(years / CLOCK.years))

/* How many turns of its long hand the years are; for calm eyes a part of one. */
export const turnsFor = (years: number, calm: boolean): number => Math.min(calm ? CLOCK.calm : CLOCK.most, years / CLOCK.turn)

/* The clock shows what the star one looks at would cost, and falls back when one looks away. */
export function showPrice(needs: Needs, years: number, dt: number): void {
  needs.pace += ((years > 0 ? paceFor(years) : 1) - needs.pace) * Math.min(1, dt * CLOCK.eager)
  needs.clock += dt * CLOCK.slow * (years > 0 ? 1 : 0.1)
}

import { GAME_MASS_PER_SUN, YEARS_PER_GAME_SECOND } from '../systems/star'
import { formatCount } from './formatCount'

const DAYS_PER_YEAR = 365.25
const THOUSAND = 1e3
const MILLION = 1e6
const BILLION = 1e9
const TRILLION = 1e12
const THOUSANDS_BELOW = MILLION - THOUSAND / 2
const MILLIONS_BELOW = 995 * MILLION
const BILLIONS_BELOW = 995 * BILLION

function twoSignificant(value: number): string {
  const two = Number(value.toPrecision(2))
  return two < THOUSAND ? String(two) : formatCount(two)
}

export interface CosmicClock {
  time: number
  epochTime: number
}

export function bangTime(clock: CosmicClock): number {
  return clock.time - clock.epochTime
}

export function ageAt(time: number, clock: CosmicClock): number {
  return Math.max(0, time - bangTime(clock))
}

export function yearsOf(gameSeconds: number): number {
  return Math.max(0, gameSeconds) * YEARS_PER_GAME_SECOND
}

function scaleOf(years: number): { number: string; long: string; short: string } {
  const value = Math.max(0, years)
  if (value < THOUSAND) {
    const whole = String(Math.round(value))
    return { number: whole, long: whole === '1' ? 'year' : 'years', short: 'yr' }
  }
  if (value < THOUSANDS_BELOW) {
    return { number: String(Math.round(value / THOUSAND)), long: 'thousand years', short: 'kyr' }
  }
  if (value < MILLIONS_BELOW) {
    return { number: twoSignificant(value / MILLION), long: 'million years', short: 'Myr' }
  }
  if (value < BILLIONS_BELOW) {
    return { number: twoSignificant(value / BILLION), long: 'billion years', short: 'Gyr' }
  }
  return { number: twoSignificant(Math.max(1, value / TRILLION)), long: 'trillion years', short: 'Tyr' }
}

export function formatYears(years: number): string {
  const scale = scaleOf(years)
  return `${scale.number} ${scale.long}`
}

export function formatYearsShort(years: number): string {
  const scale = scaleOf(years)
  return `${scale.number} ${scale.short}`
}

/* The age in whole years, and the month below a year a second (LB-128): what still moves on the HUD at the slow end of the clock. */
export function fineAgeText(years: number, yearsPerSecond: number): string {
  const whole = Math.floor(Math.max(0, years))
  const head = `Age ${whole.toLocaleString('en-US')} yr`
  return yearsPerSecond < 1 ? `${head} ${Math.floor((years - whole) * 12)} mo` : head
}

export function formatEarthYears(years: number): string {
  const value = twoSignificant(years)
  return `${value} ${value === '1' ? 'Earth year' : 'Earth years'}`
}

export function formatOrbit(years: number): string {
  if (years < 1) {
    const days = Math.round(years * DAYS_PER_YEAR)
    if (days < 1) {
      return 'less than a day'
    }
    return `${days} ${days === 1 ? 'day' : 'days'}`
  }
  return formatEarthYears(years)
}

export function keplerYears(aAU: number, starGameMass: number): number {
  return Math.sqrt(Math.pow(aAU, 3) / (starGameMass / GAME_MASS_PER_SUN))
}

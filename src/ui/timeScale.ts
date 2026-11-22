import { GAME_MASS_PER_SUN, YEARS_PER_GAME_SECOND } from '../systems/star'

const DAYS_PER_YEAR = 365.25
const THOUSAND = 1e3
const MILLION = 1e6
const BILLION = 1e9
const THOUSANDS_BELOW = MILLION - THOUSAND / 2
const MILLIONS_BELOW = 995 * MILLION

function twoSignificant(value: number): string {
  return String(Number(value.toPrecision(2)))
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
    return { number: whole, long: whole === '1' ? 'YEAR' : 'YEARS', short: 'YR' }
  }
  if (value < THOUSANDS_BELOW) {
    return { number: String(Math.round(value / THOUSAND)), long: 'THOUSAND YEARS', short: 'KYR' }
  }
  if (value < MILLIONS_BELOW) {
    return { number: twoSignificant(value / MILLION), long: 'MILLION YEARS', short: 'MYR' }
  }
  return { number: twoSignificant(value / BILLION), long: 'BILLION YEARS', short: 'GYR' }
}

export function formatYears(years: number): string {
  const scale = scaleOf(years)
  return `${scale.number} ${scale.long}`
}

export function formatYearsShort(years: number): string {
  const scale = scaleOf(years)
  return `${scale.number} ${scale.short}`
}

export function formatEarthYears(years: number): string {
  const value = twoSignificant(years)
  return `${value} ${value === '1' ? 'EARTH YEAR' : 'EARTH YEARS'}`
}

export function formatOrbit(years: number): string {
  if (years < 1) {
    const days = Math.round(years * DAYS_PER_YEAR)
    if (days < 1) {
      return 'LESS THAN A DAY'
    }
    return `${days} ${days === 1 ? 'DAY' : 'DAYS'}`
  }
  return formatEarthYears(years)
}

export function keplerYears(aAU: number, starGameMass: number): number {
  return Math.sqrt(Math.pow(aAU, 3) / (starGameMass / GAME_MASS_PER_SUN))
}

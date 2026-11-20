import { STELLAR } from '../config'
import { GAME_MASS_PER_SUN } from '../systems/star'

const SUN_LIFETIME_YEARS = 1e10
export const YEARS_PER_GAME_SECOND = SUN_LIFETIME_YEARS / STELLAR.tauRef

const DAYS_PER_YEAR = 365.25
const THOUSAND = 1e3
const MILLION = 1e6
const BILLION = 1e9
const THOUSANDS_BELOW = MILLION - THOUSAND / 2
const WHOLE_MILLIONS_BELOW = 100 * MILLION - MILLION / 2
const MILLIONS_BELOW = 995 * MILLION

function twoSignificant(value: number): string {
  return String(Number(value.toPrecision(2)))
}

export interface CosmicClock {
  time: number
  epochTime: number
}

export function ageAt(time: number, clock: CosmicClock): number {
  return Math.max(0, time - (clock.time - clock.epochTime))
}

export function yearsOf(gameSeconds: number): number {
  return Math.max(0, gameSeconds) * YEARS_PER_GAME_SECOND
}

function scaleOf(years: number): { number: string; long: string; short: string } {
  const value = Math.max(0, years)
  if (value < THOUSAND) {
    return { number: String(Math.round(value)), long: 'YEARS', short: 'YR' }
  }
  if (value < THOUSANDS_BELOW) {
    return { number: String(Math.round(value / THOUSAND)), long: 'THOUSAND YEARS', short: 'KYR' }
  }
  if (value < WHOLE_MILLIONS_BELOW) {
    return { number: String(Math.round(value / MILLION)), long: 'MILLION YEARS', short: 'MYR' }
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

export function formatOrbit(years: number): string {
  if (years < 1) {
    const days = Math.round(years * DAYS_PER_YEAR)
    if (days < 1) {
      return 'LESS THAN A DAY'
    }
    return `${days} ${days === 1 ? 'DAY' : 'DAYS'}`
  }
  const value = twoSignificant(years)
  return `${value} ${value === '1' ? 'EARTH YEAR' : 'EARTH YEARS'}`
}

export function keplerYears(aAU: number, starGameMass: number): number {
  return Math.sqrt(Math.pow(aAU, 3) / (starGameMass / GAME_MASS_PER_SUN))
}

export function starLifetimeYears(gameMass: number): number {
  const seconds = Math.max(STELLAR.minLifetime, STELLAR.tauRef * Math.pow(gameMass / STELLAR.massRef, -STELLAR.exponent))
  return seconds * YEARS_PER_GAME_SECOND
}

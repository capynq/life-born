import { starLifetimeYears } from '../systems/star'
import { formatYears } from './timeScale'

const SECONDS_PER_MINUTE = 60

const SECONDS_PER_HOUR = 3600

const TINY_MAGNITUDE = 0.01

export const MINUS = '−'

/* Two significant figures, no trailing zeros, and whole numbers from 100 up: the one format for a size, mass or distance on a card. */
export function formatSignificant(value: number): string {
  if (value >= 100) {
    return String(Math.round(value))
  }
  return String(Number(value.toPrecision(2)))
}

export function formatAge(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  if (total >= SECONDS_PER_HOUR) {
    const hours = Math.floor(total / SECONDS_PER_HOUR)
    const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
    const secs = total % SECONDS_PER_MINUTE
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  const minutes = Math.floor(total / SECONDS_PER_MINUTE)
  const secs = total % SECONDS_PER_MINUTE
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function formatMagnitude(value: number): string {
  if (value < TINY_MAGNITUDE) {
    return `<${TINY_MAGNITUDE.toFixed(2)}`
  }
  if (value < 1) {
    return value.toFixed(2)
  }
  if (value < 10) {
    return value.toFixed(1)
  }
  return String(Math.round(value))
}

const NEARLY_SPENT_YEARS = 1

export function lifeLabel(life: number, gameMass: number): string {
  const leftYears = Math.min(1, Math.max(0, 1 - life)) * starLifetimeYears(gameMass)
  if (leftYears < NEARLY_SPENT_YEARS) {
    return 'NEARLY SPENT'
  }
  return `ABOUT ${formatYears(leftYears)} LEFT`
}

import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { formatYears } from './timeScale'

export const PAUSED_FOCUS = 'PAUSED'

const MONTHS_PER_YEAR = 12
const DAYS_PER_YEAR = 365.25

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/* What one second spans, in words: whole years and up as the clock reads them, and below a year (the world rung at the slow end of the ladder) in months or days. */
export function spanOf(years: number): string {
  if (years >= 1 || !(years > 0)) {
    return formatYears(years)
  }
  const months = Math.round(years * MONTHS_PER_YEAR)
  if (months >= MONTHS_PER_YEAR) {
    return formatYears(1)
  }
  if (months >= 1) {
    return plural(months, 'MONTH', 'MONTHS')
  }
  return plural(Math.max(1, Math.round(years * DAYS_PER_YEAR)), 'DAY', 'DAYS')
}

/* `rate` is game-s of the world clock per wall second, the speed times the pace scale. A selection's fact replaces the time scale at the cosmic rung; below it the time scale stays, because there it is the news (the card carries the fact). */
export function focusLineOf(fact: string | undefined, rate: number, paused: boolean, slow = false): string {
  if (!slow && fact !== undefined && fact !== '') {
    return fact
  }
  if (paused || !(rate > 0)) {
    return PAUSED_FOCUS
  }
  return `1 SEC = ${spanOf(rate * YEARS_PER_GAME_SECOND)}`
}

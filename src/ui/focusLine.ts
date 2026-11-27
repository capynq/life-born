import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { SPEED_LADDER } from '../speedLadder'
import { rateWords } from './rateLabel'
import { formatYears } from './timeScale'

export const PAUSED_FOCUS = 'Paused'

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
    return plural(months, 'month', 'months')
  }
  return plural(Math.max(1, Math.round(years * DAYS_PER_YEAR)), 'day', 'days')
}

/* `rate` is game-s of the world clock per wall second, as commanded. A selection's fact takes the line; with none it says what one second spans. */
export function focusLineOf(fact: string | undefined, rate: number, paused: boolean): string {
  if (fact !== undefined && fact !== '') {
    return fact
  }
  if (paused || !(rate > 0)) {
    return PAUSED_FOCUS
  }
  return SPEED_LADDER.includes(rate) ? rateWords(rate) : `1 sec = ${spanOf(rate * YEARS_PER_GAME_SECOND)}`
}

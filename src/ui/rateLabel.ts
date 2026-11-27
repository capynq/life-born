import { SPEED_LADDER, STOP_YEARS, yearsPerSecondOf } from '../speedLadder'
import { formatYears, formatYearsShort } from './timeScale'

const MONTHS_PER_YEAR = 12
const THOUSAND = 1_000

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

function smallThousands(years: number): string | null {
  return years >= THOUSAND && years < 10 * THOUSAND ? String(Number((years / THOUSAND).toFixed(1))) : null
}

/* Years a second in the dock's short units: months below a year, whole years, thousands with one decimal under ten (2.5 kyr), then the clock's own Myr. */
export function yearsShort(years: number): string {
  if (years > 0 && years < 1) {
    return `${Math.max(1, Math.round(years * MONTHS_PER_YEAR))} mo`
  }
  const thousands = smallThousands(years)
  return thousands === null ? formatYearsShort(years) : `${thousands} kyr`
}

/* The same in words: 3 months, 25 years, 2.5 thousand years, 2.8 million years. */
export function yearsWords(years: number): string {
  if (years > 0 && years < 1) {
    return plural(Math.max(1, Math.round(years * MONTHS_PER_YEAR)), 'month', 'months')
  }
  const thousands = smallThousands(years)
  return thousands === null ? formatYears(years) : `${thousands} thousand years`
}

/* A stop reads its nominal years (694 kyr for 0.25x); any other rate, such as a measured one, reads what it is. */
function nominalYears(rate: number): number {
  const index = SPEED_LADDER.indexOf(rate)
  return index >= 0 ? STOP_YEARS[index] : yearsPerSecondOf(rate)
}

export function rateShort(rate: number): string {
  return yearsShort(nominalYears(rate))
}

/* The dock's readout: the owner's phrase in its short units, `1 sec = 2.8 Myr`. */
export function rateLabel(rate: number): string {
  return `1 sec = ${rateShort(rate)}`
}

export function rateWords(rate: number): string {
  return `1 sec = ${yearsWords(nominalYears(rate))}`
}

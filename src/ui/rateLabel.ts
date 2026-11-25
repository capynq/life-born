import { yearsPerSecondOf } from '../speedLadder'
import { formatYears, formatYearsShort } from './timeScale'

export function rateShort(rate: number): string {
  return formatYearsShort(yearsPerSecondOf(rate))
}

/* The dock's readout: the owner's phrase in its short units, `1 SEC = 2.8 MYR`. */
export function rateLabel(rate: number): string {
  return `1 SEC = ${rateShort(rate)}`
}

export function rateWords(rate: number): string {
  return `1 SEC = ${formatYears(yearsPerSecondOf(rate))}`
}

import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { formatYears } from './timeScale'

export const PAUSED_FOCUS = 'PAUSED'

export function focusLineOf(fact: string | undefined, effective: number, paused: boolean): string {
  if (fact !== undefined && fact !== '') {
    return fact
  }
  if (paused || !(effective > 0)) {
    return PAUSED_FOCUS
  }
  return `1 SEC = ${formatYears(effective * YEARS_PER_GAME_SECOND)}`
}

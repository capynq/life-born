import { formatYears } from './timeScale'
import { YEARS_PER_GAME_SECOND } from './timeScale'

export interface FocusCrumb {
  label: string
}

export const PAUSED_FOCUS = 'Paused'

export function focusLineOf(crumbs: readonly FocusCrumb[], effective: number, paused: boolean): string {
  if (crumbs.length > 1) {
    return crumbs
      .slice(1)
      .map((crumb) => crumb.label)
      .join(' · ')
  }
  if (paused || !(effective > 0)) {
    return PAUSED_FOCUS
  }
  return `1 s = ${formatYears(effective * YEARS_PER_GAME_SECOND)}`
}

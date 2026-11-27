import { finaleEnd } from '../app/finaleTiming'
import type { Fate } from '../features/fate'
import { rateLabel } from './rateLabel'

export const FATE_HEADING = 'How should it end? (optional)'
export const FATE_NOTE = "You can't change this later."

/* The end in minutes of play at the default clock (rate 1, the dock's `1 sec = 2.8 Myr`). */
export function fatePromise(fate: Fate): string {
  const end = finaleEnd(fate)
  if (end === null) {
    return 'This one never ends.'
  }
  return `At the default ${rateLabel(1)}, this one ends in about ${Math.round(end / 60)} minutes.`
}

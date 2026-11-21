import { finaleEnd } from '../app/finaleTiming'
import type { Fate } from '../features/fate'

export const FATE_HEADING = 'How should it end? (optional)'
export const FATE_NOTE = "You can't change this later."

export function fatePromise(fate: Fate): string {
  const end = finaleEnd(fate)
  if (end === null) {
    return 'At 1×, this one never ends.'
  }
  return `At 1×, this one ends in about ${Math.round(end / 60)} minutes.`
}

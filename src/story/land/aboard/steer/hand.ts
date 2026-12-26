import type { Input } from '../../../flight/input'
import { KEYS } from '../../../flight/keys.constants'

/* What the hand asks of a sleep in this step. Only a fresh press counts, never a key that is still down. */
export interface Hand {
  wake: boolean
  /* -1 slower, 1 faster. */
  pace: number
  /* On to the next age of the place. */
  until: boolean
}

export const NO_HAND: Hand = { wake: false, pace: 0, until: false }

/* Each is asked, so that no press of the sleep does anything else. */
const took = (i: Input, codes: readonly string[]): boolean => codes.map((code) => i.took(code)).includes(true)

export function readHand(i: Input): Hand {
  const wake = took(i, [...KEYS.hop, ...KEYS.hand])
  const pace = Number(took(i, KEYS.right)) - Number(took(i, KEYS.left))
  return { wake, pace, until: took(i, KEYS.ahead) }
}

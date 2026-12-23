import { DEFAULT_SPEED } from '../speedLadder'

/* The world's clock while the Big Bang plays: its first stars would otherwise be born under the plasma. */
export const BANG_HOLD = { rate: DEFAULT_SPEED, untilS: 9 } as const
/* How the clock's mark names it: "Held for <who>: their <age> would pass in a blink". */
export const BANG_HOLD_WORDS = { who: 'The newborn light and matter', age: 'first moments' } as const

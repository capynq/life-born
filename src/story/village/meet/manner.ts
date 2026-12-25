import { clamp, mix } from '../../base/math'
import { GREET, NEAR, WARMTH } from './meet.constants'

/* How a village takes a stranger. */
export interface Manner {
  /* 0 they keep away, 1 they come right up to him. */
  warmth: number
  /* As near as they come, or let him come, in cells. */
  near: number
  /* How many go to meet him. */
  greets: number
}

/* `lean` is a people's drive less its caution, -1 to 1, and `trust` what was won since. */
export function mannerOf(lean: number, trust: number): Manner {
  const warmth = clamp(WARMTH.mean + lean * WARMTH.lean + trust)
  return { warmth, near: mix(NEAR.shy, NEAR.warm, warmth), greets: Math.round(mix(GREET.least, GREET.most, warmth)) }
}

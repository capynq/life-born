import { clamp, mix } from '../../base/math'
import type { Pull } from '../../leap/pull'
import { LEAP } from './walk.constants'

/* Which way and how hard he goes. */
export interface Spring {
  vx: number
  vy: number
}

/* By the keys: held longer is harder, and to a side is aslant. */
export function springOf(power: number, side: number): Spring {
  const v = mix(LEAP.least, LEAP.most, clamp(power))
  return { vx: Math.sin(side * LEAP.lean) * v, vy: -Math.cos(side * LEAP.lean) * v }
}

/* How hard a leap has grown while its key was down for so many seconds: hardly for a mere tap. */
export const grownTo = (s: number): number => mix(LEAP.tap, 1, clamp(s / LEAP.holdS) ** LEAP.late)

/* By the mouse: he goes where he is pulled to. A pull downward sends him nowhere but along. */
export function pulledOff({ x, y, power }: Pull): Spring {
  const up = Math.max(-y, LEAP.up)
  const v = mix(LEAP.least, LEAP.most, power) / Math.hypot(x, up)
  return { vx: x * v, vy: -up * v }
}

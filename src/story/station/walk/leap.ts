import { clamp, mix } from '../../base/math'
import type { Pull } from '../../leap/pull'
import type { Body } from './body'
import { LEAP } from './walk.constants'

/* Which way and how hard he goes. */
export interface Spring {
  vx: number
  vy: number
}

/* By the keys: held longer is harder, and to a side is aslant. */
export function springOf(power: number, side: number, lean: number = LEAP.lean): Spring {
  const v = mix(LEAP.least, LEAP.most, clamp(power))
  return { vx: Math.sin(side * lean) * v, vy: -Math.cos(side * lean) * v }
}

/* Straight to what floats over him, against so much of a pull. */
export function risesTo(from: { x: number; y: number }, to: { x: number; y: number }, pull: number): Spring {
  const v = Math.max(LEAP.least, Math.sqrt(2.4 * pull * Math.abs(to.y - from.y)))
  return { vx: ((to.x - from.x) / (Math.abs(to.y - from.y) || 1)) * v, vy: -v }
}

/* How hard a leap has grown while its key was down for so many seconds: hardly for a mere tap. */
export const grownTo = (s: number): number => mix(LEAP.tap, 1, clamp(s / LEAP.holdS) ** LEAP.late)

/* By the mouse: he goes where he is pulled to. A pull downward sends him nowhere but along. */
export function pulledOff({ x, y, power }: Pull): Spring {
  const up = Math.max(-y, LEAP.up)
  const v = mix(LEAP.least, LEAP.most, power) / Math.hypot(x, up)
  return { vx: x * v, vy: -up * v }
}

/* Drawn into the wall he hangs on he goes up along it. */
export const offWall = ({ mode, side }: Body, s: Spring): Spring => (mode === 'hold' && s.vx * side > 0 ? { vx: 0, vy: -Math.hypot(s.vx, s.vy) } : s)

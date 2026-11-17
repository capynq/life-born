import { WORLD_PER_X } from './constants'
import { orbitOffsetInto } from './kepler'
import type { Offset } from './types'

export const R_IN = 0.25

export function displayRadius(r: number): number {
  return R_IN + Math.sqrt(Math.max(0, r))
}

export function displayOffsetInto(
  out: Offset,
  x: number,
  e: number,
  omega: number,
  m0: number,
  period: number,
  t: number,
): Offset {
  orbitOffsetInto(out, x, e, omega, m0, period, t)
  const len = Math.hypot(out.dx, out.dy)
  if (len === 0) {
    return out
  }
  const k = displayRadius(len / WORLD_PER_X) / len
  out.dx *= k
  out.dy *= k
  return out
}

export function displayOffset(
  x: number,
  e: number,
  omega: number,
  m0: number,
  period: number,
  t: number,
): Offset {
  return displayOffsetInto({ dx: 0, dy: 0 }, x, e, omega, m0, period, t)
}

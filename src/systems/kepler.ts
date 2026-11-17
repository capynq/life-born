import { MOON_MIN_PERIOD, MOON_P0, MOON_XM_REF, MIN_PERIOD, P0, WORLD_PER_X } from './constants'
import type { Offset } from './types'

const TAU = 2 * Math.PI
const KEPLER_TOL = 1e-14
const KEPLER_MAX_ITER = 60
const DANBY_E = 0.8

export function wrapAngle(angle: number): number {
  return angle - TAU * Math.round(angle / TAU)
}

export function solveKepler(M: number, e: number): number {
  const m = wrapAngle(M)
  let E = e > DANBY_E ? m + 0.85 * e * Math.sign(Math.sin(m)) : m + e * Math.sin(m)
  for (let i = 0; i < KEPLER_MAX_ITER; i++) {
    const step = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E))
    E -= step
    if (Math.abs(step) < KEPLER_TOL) {
      break
    }
  }
  return E
}

export function planetPeriod(x: number): number {
  return MIN_PERIOD + P0 * Math.pow(x, 1.5)
}

export function moonPeriod(xm: number): number {
  return MOON_MIN_PERIOD + MOON_P0 * Math.pow(xm / MOON_XM_REF, 1.5)
}

export function orbitOffsetInto(
  out: Offset,
  x: number,
  e: number,
  omega: number,
  m0: number,
  period: number,
  t: number,
): Offset {
  const E = solveKepler(m0 + (TAU * t) / period, e)
  const a = x * WORLD_PER_X
  const px = a * (Math.cos(E) - e)
  const py = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const c = Math.cos(omega)
  const s = Math.sin(omega)
  out.dx = px * c - py * s
  out.dy = px * s + py * c
  return out
}

export function orbitOffset(
  x: number,
  e: number,
  omega: number,
  m0: number,
  period: number,
  t: number,
): Offset {
  return orbitOffsetInto({ dx: 0, dy: 0 }, x, e, omega, m0, period, t)
}

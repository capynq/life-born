import { WORLD_PER_X } from './constants'
import { R_IN } from './display'
import { orbitOffsetInto } from './kepler'
import type { Offset, SystemSpec } from './types'

export const DRAW_SCALE = 0.25

export function drawnOrbitRadius(r: number): number {
  return DRAW_SCALE * (R_IN + Math.sqrt(Math.max(0, r)))
}

export function drawnOffsetInto(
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
  const k = drawnOrbitRadius(len / WORLD_PER_X) / len
  out.dx *= k
  out.dy *= k
  return out
}

/* A wide giant is too far out to be anyone's neighbour: a world alone inside it keeps the room its own orbit gives. */
export function orbitGapWorld(spec: SystemSpec, planetIndex: number): number {
  const own = drawnOrbitRadius(spec.planets[planetIndex].x)
  let gap = Number.POSITIVE_INFINITY
  spec.planets.forEach((q, j) => {
    if (j !== planetIndex && q.wide !== true) {
      gap = Math.min(gap, Math.abs(drawnOrbitRadius(q.x) - own))
    }
  })
  return Number.isFinite(gap) ? gap : own
}

export function minOrbitGapWorld(spec: SystemSpec): number {
  const radii = spec.planets.map((p) => drawnOrbitRadius(p.x)).sort((a, b) => a - b)
  let gap = Number.POSITIVE_INFINITY
  for (let i = 1; i < radii.length; i++) {
    gap = Math.min(gap, radii[i] - radii[i - 1])
  }
  return gap
}

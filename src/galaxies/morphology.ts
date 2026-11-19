import type { GalaxySource } from './cluster'
import { nearImage } from '../render/period'

export type Morphology = 'DISC' | 'IRREGULAR' | 'ELLIPTICAL'
export type SizeClass = 'DWARF' | 'STANDARD' | 'GIANT'

export interface Shape {
  morph: Morphology
  vOverSigma: number
  axisRatio: number
}

const DISC_V_OVER_SIGMA = 1
const IRREGULAR_AXIS_RATIO = 0.5
const DWARF_BELOW = 20
const GIANT_ABOVE = 80
const EPSILON = 1e-9

export function sizeClassOf(count: number): SizeClass {
  if (count < DWARF_BELOW) {
    return 'DWARF'
  }
  if (count > GIANT_ABOVE) {
    return 'GIANT'
  }
  return 'STANDARD'
}

export function shapeOf(
  source: Pick<GalaxySource, 'x' | 'y' | 'vx' | 'vy' | 'mass' | 'period'>,
  members: readonly number[],
  cx: number,
  cy: number,
  bulkVx: number,
  bulkVy: number,
): Shape {
  const n = members.length
  const period = source.period ?? 0
  let rotSum = 0
  let relSq = 0
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const i of members) {
    const rx = nearImage(source.x[i], cx, period) - cx
    const ry = nearImage(source.y[i], cy, period) - cy
    const ux = source.vx[i] - bulkVx
    const uy = source.vy[i] - bulkVy
    sxx += rx * rx
    syy += ry * ry
    sxy += rx * ry
    relSq += ux * ux + uy * uy
    const r = Math.hypot(rx, ry)
    if (r > EPSILON) {
      rotSum += (rx * uy - ry * ux) / r
    }
  }
  const rotation = rotSum / n
  const sigma = Math.sqrt(Math.max(0, relSq / n - rotation * rotation))
  const vOverSigma = Math.abs(rotation) / Math.max(sigma, EPSILON)

  const a = sxx / n
  const b = syy / n
  const c = sxy / n
  const half = (a + b) / 2
  const spread = Math.sqrt(Math.max(0, ((a - b) / 2) ** 2 + c * c))
  const major = half + spread
  const minor = Math.max(0, half - spread)
  const axisRatio = major > EPSILON ? Math.sqrt(minor / major) : 1

  let morph: Morphology = 'ELLIPTICAL'
  if (vOverSigma >= DISC_V_OVER_SIGMA) {
    morph = 'DISC'
  } else if (axisRatio < IRREGULAR_AXIS_RATIO) {
    morph = 'IRREGULAR'
  }
  return { morph, vOverSigma, axisRatio }
}

export function morphLabel(morph: Morphology, size: SizeClass): string {
  return `${size} ${morph}`
}

export const MORPH_WINS = 3

export interface MorphTrack {
  morph: Morphology
  pending: Morphology
  wins: number
}

export function settleMorph(previous: MorphTrack | undefined, observed: Morphology): MorphTrack {
  if (previous === undefined || observed === previous.morph) {
    return { morph: observed, pending: observed, wins: 0 }
  }
  const wins = observed === previous.pending ? previous.wins + 1 : 1
  if (wins >= MORPH_WINS) {
    return { morph: observed, pending: observed, wins: 0 }
  }
  return { morph: previous.morph, pending: observed, wins }
}

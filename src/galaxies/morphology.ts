import type { GalaxySource } from './cluster'
import { Kind } from '../sim/bodies'
import { nearImage } from '../render/period'

export type Morphology = 'DISC' | 'SPIRAL' | 'BARRED SPIRAL' | 'IRREGULAR' | 'ELLIPTICAL'
export type SizeClass = 'DWARF' | 'STANDARD' | 'GIANT'

export interface Kinematics {
  vOverSigma: number
  oneWay: number
  axisRatio: number
  bar: number
  spiral: number
  barNoise: number
  spiralNoise: number
}

export interface Shape extends Kinematics {
  morph: Morphology
}

/* A disc turns one way: v/sigma >= 1 with >= 80% of its stars on the same sense, and stays a disc down to 0.85 and 75%. Arms: a winding m = 2 or 3 pattern that trails the spin, as trailing minus leading amplitude so shot noise cancels on average. Bar: an m = 2 elongation with one phase across the inner r50. Each must clear both an amplitude and a multiple of its 1/sqrt(N) noise. */
const DISC_ENTER = { vOverSigma: 1, oneWay: 0.8 }
const DISC_KEEP = { vOverSigma: 0.85, oneWay: 0.75 }
const ARMS_ENTER = { amplitude: 0.15, sigmas: 2.5 }
const ARMS_KEEP = { amplitude: 0.1, sigmas: 1.8 }
const BAR_ENTER = { amplitude: 0.2, sigmas: 2.5 }
const BAR_KEEP = { amplitude: 0.15, sigmas: 1.8 }
const BAR_PHASE_SPREAD = Math.PI / 4
const BAR_HARMONIC_RATIO = 1.5
const IRREGULAR_AXIS_RATIO = 0.5
const DWARF_BELOW = 20
const GIANT_ABOVE = 80
const EPSILON = 1e-9
const MIN_KIN_STARS = 12
const SHRINK = 0.75
const CORE_SHARE = 0.5
const SHRINK_PASSES = 12
const DISC_REACH = 2
const INNER_EDGE = 0.2
const BAR_SPLIT = 0.6
const PITCH_MAX = 10
const ARM_MODES = [2, 3] as const

export function sizeClassOf(count: number): SizeClass {
  if (count < DWARF_BELOW) {
    return 'DWARF'
  }
  if (count > GIANT_ABOVE) {
    return 'GIANT'
  }
  return 'STANDARD'
}

export function isDiscFamily(morph: Morphology | undefined): boolean {
  return morph === 'DISC' || morph === 'SPIRAL' || morph === 'BARRED SPIRAL'
}

type ShapeSource = Pick<GalaxySource, 'x' | 'y' | 'vx' | 'vy' | 'mass' | 'period' | 'kind' | 'hubble'>

function axisRatioOf(source: ShapeSource, members: readonly number[], cx: number, cy: number): number {
  const n = members.length
  const period = source.period ?? 0
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const i of members) {
    const rx = nearImage(source.x[i], cx, period) - cx
    const ry = nearImage(source.y[i], cy, period) - cy
    sxx += rx * rx
    syy += ry * ry
    sxy += rx * ry
  }
  const a = sxx / n
  const b = syy / n
  const c = sxy / n
  const half = (a + b) / 2
  const spread = Math.sqrt(Math.max(0, ((a - b) / 2) ** 2 + c * c))
  const major = half + spread
  const minor = Math.max(0, half - spread)
  return major > EPSILON ? Math.sqrt(minor / major) : 1
}

/* Member stars about their own shrinking centre, inside 2 r50, in the frame of the stars inside r50 with the Hubble flow added back, as the disc probes measure them. */
export function kinematicsOf(source: ShapeSource, members: readonly number[], cx: number, cy: number): Kinematics {
  const period = source.period ?? 0
  const hubble = source.hubble ?? 0
  let stars = members.filter((i) => source.kind[i] === Kind.Star)
  if (stars.length < MIN_KIN_STARS) {
    stars = members.slice()
  }
  const n = stars.length
  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const w = new Float64Array(n)
  let ox = 0
  let oy = 0
  let ow = 0
  for (let k = 0; k < n; k++) {
    const i = stars[k]
    px[k] = nearImage(source.x[i], cx, period)
    py[k] = nearImage(source.y[i], cy, period)
    w[k] = source.mass[i] > 0 ? source.mass[i] : 1
    ox += w[k] * px[k]
    oy += w[k] * py[k]
    ow += w[k]
  }
  ox /= ow
  oy /= ow
  let radius = 0
  for (let k = 0; k < n; k++) {
    radius = Math.max(radius, Math.hypot(px[k] - ox, py[k] - oy))
  }
  for (let pass = 0; pass < SHRINK_PASSES; pass++) {
    radius *= SHRINK
    let sx = 0
    let sy = 0
    let sw = 0
    let inside = 0
    for (let k = 0; k < n; k++) {
      if (Math.hypot(px[k] - ox, py[k] - oy) < radius) {
        sx += w[k] * px[k]
        sy += w[k] * py[k]
        sw += w[k]
        inside++
      }
    }
    if (inside < Math.max(MIN_KIN_STARS, n * CORE_SHARE)) {
      break
    }
    ox = sx / sw
    oy = sy / sw
  }
  const d = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    d[k] = Math.hypot(px[k] - ox, py[k] - oy)
  }
  const sorted = Array.from(d).sort((a, b) => a - b)
  const r50 = Math.max(EPSILON, sorted[Math.min(n - 1, Math.floor(0.5 * (n - 1)))])
  let ux = 0
  let uy = 0
  let uw = 0
  for (let k = 0; k < n; k++) {
    if (d[k] < r50) {
      ux += w[k] * source.vx[stars[k]]
      uy += w[k] * source.vy[stars[k]]
      uw += w[k]
    }
  }
  if (uw > 0) {
    ux /= uw
    uy /= uw
  }
  const reach = DISC_REACH * r50
  let count = 0
  let sumVt = 0
  let sumVr2 = 0
  let sumVt2 = 0
  let spin = 0
  const vt = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    if (d[k] >= reach || d[k] <= EPSILON) {
      continue
    }
    const rx = px[k] - ox
    const ry = py[k] - oy
    const wx = source.vx[stars[k]] - ux + hubble * rx
    const wy = source.vy[stars[k]] - uy + hubble * ry
    const t = (rx * wy - ry * wx) / d[k]
    const r = (rx * wx + ry * wy) / d[k]
    vt[k] = t
    count++
    sumVt += t
    sumVt2 += t * t
    sumVr2 += r * r
    spin += w[k] * d[k] * t
  }
  if (count < MIN_KIN_STARS) {
    return { vOverSigma: 0, oneWay: 0.5, axisRatio: axisRatioOf(source, members, cx, cy), bar: 0, spiral: 0, barNoise: 1, spiralNoise: 1 }
  }
  const mean = sumVt / count
  const sigma = Math.sqrt(Math.max(EPSILON, (sumVr2 + sumVt2) / count - mean * mean))
  const sense = spin >= 0 ? 1 : -1
  let same = 0
  for (let k = 0; k < n; k++) {
    if (d[k] < reach && d[k] > EPSILON && vt[k] * sense > 0) {
      same++
    }
  }
  return {
    vOverSigma: Math.abs(mean) / sigma,
    oneWay: same / count,
    axisRatio: axisRatioOf(source, members, cx, cy),
    ...structureOf(px, py, d, ox, oy, r50, sense),
  }
}

function structureOf(px: Float64Array, py: Float64Array, d: Float64Array, ox: number, oy: number, r50: number, sense: number): Pick<Kinematics, 'bar' | 'spiral' | 'barNoise' | 'spiralNoise'> {
  const n = d.length
  const inner = [0, 0, 0, 0, 0, 0]
  const halves = [0, 0, 0, 0]
  let nInner = 0
  let nHalf0 = 0
  let nHalf1 = 0
  const thetas: number[] = []
  const logs: number[] = []
  for (let k = 0; k < n; k++) {
    if (d[k] < INNER_EDGE * r50 || d[k] >= DISC_REACH * r50) {
      continue
    }
    const th = Math.atan2(py[k] - oy, px[k] - ox)
    thetas.push(th)
    logs.push(Math.log(d[k] / r50))
    if (d[k] < r50) {
      nInner++
      for (let m = 1; m <= 3; m++) {
        inner[2 * (m - 1)] += Math.cos(m * th)
        inner[2 * (m - 1) + 1] += Math.sin(m * th)
      }
      const half = d[k] < BAR_SPLIT * r50 ? 0 : 2
      halves[half] += Math.cos(2 * th)
      halves[half + 1] += Math.sin(2 * th)
      if (half === 0) {
        nHalf0++
      } else {
        nHalf1++
      }
    }
  }
  let bar = 0
  if (nInner >= MIN_KIN_STARS && nHalf0 > 0 && nHalf1 > 0) {
    const a1 = Math.hypot(inner[0], inner[1]) / nInner
    const a2 = Math.hypot(inner[2], inner[3]) / nInner
    const a3 = Math.hypot(inner[4], inner[5]) / nInner
    let gap = Math.atan2(halves[1], halves[0]) - Math.atan2(halves[3], halves[2])
    gap = Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap)))
    if (gap < BAR_PHASE_SPREAD && a2 >= BAR_HARMONIC_RATIO * a1 && a2 >= BAR_HARMONIC_RATIO * a3) {
      bar = Math.sqrt(Math.max(0, a2 * a2 - 1 / nInner))
    }
  }
  const full = armsOf(thetas, logs, sense, -Infinity)
  const outer = armsOf(thetas, logs, sense, 0)
  const arms = full.excess * Math.sqrt(full.count) >= outer.excess * Math.sqrt(outer.count) ? full : outer
  return { bar, spiral: arms.excess, barNoise: 1 / Math.sqrt(Math.max(1, nInner)), spiralNoise: 1 / Math.sqrt(Math.max(1, arms.count)) }
}

/* Trailing minus leading log-spiral amplitude, the best of m = 2 and 3 over pitches 45 down to about 11 degrees, for the stars at ln(r / r50) >= from; outside r50 alone it sees arms past a bar. */
function armsOf(thetas: readonly number[], logs: readonly number[], sense: number, from: number): { excess: number; count: number } {
  let count = 0
  for (const u of logs) {
    if (u >= from) {
      count++
    }
  }
  if (count < MIN_KIN_STARS) {
    return { excess: -1, count: Math.max(1, count) }
  }
  let excess = -1
  for (const m of ARM_MODES) {
    let trailing = 0
    let leading = 0
    for (let p = m; p <= PITCH_MAX; p++) {
      for (const signed of [p, -p]) {
        let re = 0
        let im = 0
        for (let k = 0; k < thetas.length; k++) {
          if (logs[k] < from) {
            continue
          }
          const a = m * thetas[k] + signed * logs[k]
          re += Math.cos(a)
          im += Math.sin(a)
        }
        const amp = Math.hypot(re, im) / count
        if (signed * sense > 0) {
          trailing = Math.max(trailing, amp)
        } else {
          leading = Math.max(leading, amp)
        }
      }
    }
    excess = Math.max(excess, trailing - leading)
  }
  return { excess, count }
}

function clears(value: number, noise: number, gate: { amplitude: number; sigmas: number }): boolean {
  return value >= gate.amplitude && value >= gate.sigmas * noise
}

export function classify(k: Kinematics, previous?: Morphology): Morphology {
  const wasDisc = isDiscFamily(previous)
  const gate = wasDisc ? DISC_KEEP : DISC_ENTER
  if (k.vOverSigma >= gate.vOverSigma && k.oneWay >= gate.oneWay) {
    const arms = clears(k.spiral, k.spiralNoise, previous === 'SPIRAL' || previous === 'BARRED SPIRAL' ? ARMS_KEEP : ARMS_ENTER)
    const bar = clears(k.bar, k.barNoise, previous === 'BARRED SPIRAL' ? BAR_KEEP : BAR_ENTER)
    if (arms && bar) {
      return 'BARRED SPIRAL'
    }
    return arms ? 'SPIRAL' : 'DISC'
  }
  return k.axisRatio < IRREGULAR_AXIS_RATIO ? 'IRREGULAR' : 'ELLIPTICAL'
}

export function shapeOf(
  source: ShapeSource,
  members: readonly number[],
  cx: number,
  cy: number,
  bulkVx?: number,
  bulkVy?: number,
): Shape {
  void bulkVx
  void bulkVy
  const k = kinematicsOf(source, members, cx, cy)
  return { morph: classify(k), ...k }
}

const SIZE_WORD: Record<SizeClass, string> = { DWARF: 'Dwarf', STANDARD: 'Standard', GIANT: 'Giant' }

const MORPH_WORD: Record<Morphology, string> = { DISC: 'disc', SPIRAL: 'spiral', 'BARRED SPIRAL': 'barred spiral', IRREGULAR: 'irregular', ELLIPTICAL: 'elliptical' }

export function morphWord(morph: Morphology): string {
  return MORPH_WORD[morph]
}

export function morphLabel(morph: Morphology, size: SizeClass): string {
  return `${SIZE_WORD[size]} ${MORPH_WORD[morph]}`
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

import { smoothstep } from './camera'
import { nearImage } from './period'
import { LABEL_MIN_RADIUS_PX } from '../galaxies/labels'
import type { Galaxy } from '../galaxies/tracker'

export const OUTLINE_BINS = 32

export const OUTLINE_PERCENTILE = 0.85

export const REACH_PERCENTILE = 0.9

export const OUTLINE_PAD = 0.5

export const OUTLINE_FLOOR = 0.5

export const OUTLINE_CEIL = 3

export const OUTLINE_SHOW_PX = LABEL_MIN_RADIUS_PX

export const OUTLINE_FULL_PX = 2 * LABEL_MIN_RADIUS_PX

export const FAR_OUTLINE_DIM = 0.5

const MIN_BIN_MEMBERS = 2

export const TAU = Math.PI * 2

export interface Outline {
  shape: Float64Array
  goal: Float64Array
  reach: Float64Array
  reachGoal: Float64Array
  members: ReadonlySet<number> | undefined
  cx: number
  cy: number
  focus: number
  bornMs: number
}

interface Binned {
  kept: number
  mean: number
}

export function binAngle(bin: number): number {
  return ((bin + 0.5) / OUTLINE_BINS) * TAU - Math.PI
}

/* Outline opacity: lod is the star LOD (1 at normal zoom, 0 once galaxies are glows); a galaxy's outline also ramps in by its own on-screen size from OUTLINE_SHOW_PX to the label size. */

export function outlineVisibility(maxRadiusCssPx: number, lod: number): number {
  const l = Math.min(1, Math.max(0, lod))
  const size = smoothstep((maxRadiusCssPx - OUTLINE_SHOW_PX) / (OUTLINE_FULL_PX - OUTLINE_SHOW_PX))
  return Math.max(l, size * (FAR_OUTLINE_DIM + (1 - FAR_OUTLINE_DIM) * l))
}

export function massOf(g: Galaxy): number {
  return g.stellarMass > 0 ? g.stellarMass : g.count
}

/* Jacobi-style cut: a galaxy keeps only the members inside r_J = D (m / 3M)^(1/3) of the nearest galaxy heavier than it. */

export function tidalRadius(g: Galaxy, galaxies: readonly Galaxy[], period: number): number {
  const m = massOf(g)
  let nearest = Infinity
  let heavier = 0
  for (const o of galaxies) {
    if (o.uid === g.uid || massOf(o) <= m) {
      continue
    }
    const d = Math.hypot(nearImage(o.cx, g.cx, period) - g.cx, nearImage(o.cy, g.cy, period) - g.cy)
    if (d < nearest) {
      nearest = d
      heavier = massOf(o)
    }
  }
  return nearest === Infinity ? Infinity : nearest * Math.cbrt(m / (3 * heavier))
}

function fillGaps(out: Float64Array, fallback: number): void {
  let first = -1
  for (let b = 0; b < OUTLINE_BINS; b++) {
    if (!Number.isNaN(out[b])) {
      first = b
      break
    }
  }
  if (first < 0) {
    out.fill(fallback)
    return
  }
  let prev = first
  for (let step = 1; step <= OUTLINE_BINS; step++) {
    const b = (first + step) % OUTLINE_BINS
    if (Number.isNaN(out[b])) {
      continue
    }
    const len = ((b - prev + OUTLINE_BINS) % OUTLINE_BINS) || OUTLINE_BINS
    for (let g = 1; g < len; g++) {
      out[(prev + g) % OUTLINE_BINS] = out[prev] + ((out[b] - out[prev]) * g) / len
    }
    prev = b
  }
}

function radialLayout(px: ArrayLike<number>, py: ArrayLike<number>, n: number, cx: number, cy: number): { radii: Float64Array; bins: Int32Array } {
  const radii = new Float64Array(n)
  const bins = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    const dx = px[k] - cx
    const dy = py[k] - cy
    radii[k] = Math.hypot(dx, dy)
    bins[k] = Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS))
  }
  return { radii, bins }
}

function medianOf(values: Float64Array): number {
  return values.slice().sort()[values.length >> 1]
}

function trimmedCentre(px: ArrayLike<number>, py: ArrayLike<number>, n: number, cx: number, cy: number, hi: number): [number, number] {
  let sx = 0
  let sy = 0
  let count = 0
  for (let k = 0; k < n; k++) {
    if (Math.hypot(px[k] - cx, py[k] - cy) <= hi) {
      sx += px[k]
      sy += py[k]
      count++
    }
  }
  return count === 0 ? [cx, cy] : [sx / count, sy / count]
}

function binPercentiles(radii: Float64Array, bins: Int32Array, n: number, hi: number, percentile: number, pad: number, out: Float64Array): Binned {
  const starts = new Int32Array(OUTLINE_BINS + 1)
  let kept = 0
  let sum = 0
  for (let k = 0; k < n; k++) {
    if (radii[k] <= hi) {
      starts[bins[k] + 1]++
      kept++
      sum += radii[k]
    }
  }
  for (let b = 0; b < OUTLINE_BINS; b++) {
    starts[b + 1] += starts[b]
  }
  const cursor = starts.slice(0, OUTLINE_BINS)
  const flat = new Float64Array(kept)
  for (let k = 0; k < n; k++) {
    if (radii[k] <= hi) {
      flat[cursor[bins[k]]++] = radii[k]
    }
  }
  for (let b = 0; b < OUTLINE_BINS; b++) {
    const start = starts[b]
    const count = starts[b + 1] - start
    if (count < MIN_BIN_MEMBERS) {
      out[b] = Number.NaN
      continue
    }
    const sorted = flat.subarray(start, start + count).sort()
    out[b] = sorted[Math.min(count - 1, Math.floor(percentile * count))] + pad
  }
  return { kept, mean: sum / kept }
}

function smoothBins(out: Float64Array): void {
  const src = out.slice(0, OUTLINE_BINS)
  for (let b = 0; b < OUTLINE_BINS; b++) {
    out[b] = 0.25 * src[(b + OUTLINE_BINS - 1) % OUTLINE_BINS] + 0.5 * src[b] + 0.25 * src[(b + 1) % OUTLINE_BINS]
  }
}

export function profileOf(
  px: ArrayLike<number>,
  py: ArrayLike<number>,
  n: number,
  cx0: number,
  cy0: number,
  linkWorld: number,
  out: Float64Array,
): void {
  const seedRef = Math.max(medianOf(radialLayout(px, py, n, cx0, cy0).radii), linkWorld)
  const [cx, cy] = trimmedCentre(px, py, n, cx0, cy0, OUTLINE_CEIL * seedRef)
  const { radii, bins } = radialLayout(px, py, n, cx, cy)
  const pad = OUTLINE_PAD * linkWorld
  const ref = Math.max(medianOf(radii), linkWorld)
  const hi = OUTLINE_CEIL * ref
  const lo = OUTLINE_FLOOR * ref
  const { mean } = binPercentiles(radii, bins, n, hi, OUTLINE_PERCENTILE, pad, out)
  fillGaps(out, mean + pad)
  for (let b = 0; b < OUTLINE_BINS; b++) {
    out[b] = Math.min(hi, Math.max(lo, out[b]))
  }
  smoothBins(out)
  out[OUTLINE_BINS] = cx
  out[OUTLINE_BINS + 1] = cy
}

/* Fills the first OUTLINE_BINS of out with the reach radius around (cx, cy). Returns the members used; 0 means none fell inside the tidal radius. */

export function reachProfileOf(
  px: ArrayLike<number>,
  py: ArrayLike<number>,
  n: number,
  cx: number,
  cy: number,
  linkWorld: number,
  tidal: number,
  out: Float64Array,
): number {
  const { radii, bins } = radialLayout(px, py, n, cx, cy)
  const pad = OUTLINE_PAD * linkWorld
  const { kept, mean } = binPercentiles(radii, bins, n, tidal, REACH_PERCENTILE, pad, out)
  if (kept === 0) {
    return 0
  }
  fillGaps(out, mean + pad)
  for (let b = 0; b < OUTLINE_BINS; b++) {
    out[b] = Math.min(tidal, out[b])
  }
  smoothBins(out)
  return kept
}

export function chaikin(src: Float64Array, n: number, dst: Float64Array): number {
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const px = src[2 * i]
    const py = src[2 * i + 1]
    const qx = src[2 * j]
    const qy = src[2 * j + 1]
    dst[4 * i] = 0.75 * px + 0.25 * qx
    dst[4 * i + 1] = 0.75 * py + 0.25 * qy
    dst[4 * i + 2] = 0.25 * px + 0.75 * qx
    dst[4 * i + 3] = 0.25 * py + 0.75 * qy
  }
  return 2 * n
}

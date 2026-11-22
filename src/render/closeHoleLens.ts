import { B_CRIT, deflection } from './closeHoleOrbit'

/* Background lensing of point sources. The starfield is treated as a source plane LENS_DISTANCE behind the hole: a ray at
   screen radius rho (impact parameter rho / s) arrives from source radius f(rho) = rho - s D alpha(rho / s), with alpha
   the exact deflection. f rises monotonically from minus infinity at the shadow edge, so a source at radius y has one
   image outside the Einstein ring on its own side (f = y) and one inside it on the far side (f = -y). Fills are never
   remapped. */

export const LENS_DISTANCE = 25
const NEAR_POINTS = 64
const NEAR_FLOOR = 1e-6
const FINE_STEP = 0.25
const FINE_REACH = 480
const FAR_REACH = 20000
const FAR_POINTS = 120

export interface HoleLens {
  scale: number
  rhoC: number
  rho: Float64Array
  f: Float64Array
}

export interface BentPoint {
  count: number
  x0: number
  y0: number
  arc0: number
  gain0: number
  dim0: number
  x1: number
  y1: number
  arc1: number
  gain1: number
  dim1: number
}

export function blankBent(): BentPoint {
  return { count: 0, x0: 0, y0: 0, arc0: 0, gain0: 0, dim0: 1, x1: 0, y1: 0, arc1: 0, gain1: 0, dim1: 1 }
}

export function buildLens(size: number, distance = LENS_DISTANCE): HoleLens {
  const scale = size / B_CRIT
  const rhoC = size
  const rho: number[] = []
  for (let k = NEAR_POINTS; k >= 1; k--) {
    rho.push(rhoC + Math.pow(10, Math.log10(NEAR_FLOOR) * (k / NEAR_POINTS)))
  }
  for (let r = rhoC + 1 + FINE_STEP; r < FINE_REACH; r += FINE_STEP) {
    rho.push(r)
  }
  for (let k = 0; k <= FAR_POINTS; k++) {
    rho.push(FINE_REACH * Math.pow(FAR_REACH / FINE_REACH, k / FAR_POINTS))
  }
  const grid = Float64Array.from(rho)
  const f = new Float64Array(grid.length)
  for (let k = 0; k < grid.length; k++) {
    f[k] = grid[k] - scale * distance * deflection(grid[k] / scale)
  }
  return { scale, rhoC, rho: grid, f }
}

const slopeScratch = { slope: 1 }

export function invertLens(lens: HoleLens, y: number, out = slopeScratch): number {
  const f = lens.f
  const last = f.length - 1
  if (y >= f[last]) {
    out.slope = 1
    return lens.rho[last] + (y - f[last])
  }
  if (y <= f[0]) {
    out.slope = (lens.rho[1] - lens.rho[0]) / (f[1] - f[0])
    return lens.rho[0]
  }
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (f[mid] <= y) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const span = f[hi] - f[lo]
  const w = (y - f[lo]) / span
  out.slope = (lens.rho[hi] - lens.rho[lo]) / span
  return lens.rho[lo] + (lens.rho[hi] - lens.rho[lo]) * w
}

export function einsteinRadius(lens: HoleLens): number {
  return invertLens(lens, 0)
}

const ARC_CAP = Math.PI
export const ARC_MIN = 0.5

/* Images of a point source at offset (dx, dy) from the hole centre. arc is the half-length in pixels of the tangential
   smear of a one-pixel source (tangential magnification rho / y); gain is the total magnification. dim is the light per
   drawn pixel relative to the source: min(1, gain) for an image drawn as one pixel, min(1, radial) along an arc. */
export function bendInto(lens: HoleLens, dx: number, dy: number, out: BentPoint): BentPoint {
  let y = Math.hypot(dx, dy)
  let ux = 1
  let uy = 0
  if (y > 1e-9) {
    ux = dx / y
    uy = dy / y
  } else {
    y = 0
  }
  const r0 = invertLens(lens, y, slopeScratch)
  const d0 = slopeScratch.slope
  const r1 = invertLens(lens, -y, slopeScratch)
  const d1 = slopeScratch.slope
  const t0 = y > 0 ? r0 / y : Infinity
  const t1 = y > 0 ? r1 / y : Infinity
  out.count = 2
  out.x0 = ux * r0
  out.y0 = uy * r0
  out.arc0 = Math.min(ARC_CAP * r0, Math.max(0, 0.5 * (t0 - 1)))
  out.gain0 = t0 * d0
  out.dim0 = out.arc0 >= ARC_MIN ? Math.min(1, d0) : Math.min(1, out.gain0)
  out.x1 = -ux * r1
  out.y1 = -uy * r1
  out.arc1 = Math.min(ARC_CAP * r1, Math.max(0, 0.5 * (t1 - 1)))
  out.gain1 = t1 * d1
  out.dim1 = out.arc1 >= ARC_MIN ? Math.min(1, d1) : Math.min(1, out.gain1)
  return out
}

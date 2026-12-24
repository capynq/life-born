import type { Galaxy } from '../galaxies/tracker'
import { wrapDelta } from '../sim/period'

/* Page-side image helpers for the expanding box. A period of 0 means the box is off and every helper is the identity, so the page draws exactly as before. */

export function nearImage(v: number, centre: number, period: number): number {
  return period > 0 ? centre + wrapDelta(v - centre, period) : v
}

const NEAR_LIMIT = 1e-9

/* `Math.hypot(dx, dy) > limit`, which makes garbage on every call: the squares settle it, and hypot is asked only within rounding of the limit. */
export function fartherThan(dx: number, dy: number, limit: number): boolean {
  if (limit >= 0) {
    const square = dx * dx + dy * dy
    const bound = limit * limit
    if (square > bound * (1 + NEAR_LIMIT)) {
      return true
    }
    if (square < bound * (1 - NEAR_LIMIT)) {
      return false
    }
  }
  return Math.hypot(dx, dy) > limit
}

export function wrapCoord(v: number, origin: number, period: number): number {
  return period > 0 ? v - period * Math.floor((v - origin) / period) : v
}

export class ImagedPositions {
  x = new Float64Array(0)
  y = new Float64Array(0)

  take(n: number, xs: ArrayLike<number>, ys: ArrayLike<number>, cx: number, cy: number, period: number): void {
    if (this.x.length < n) {
      this.x = new Float64Array(Math.max(n, this.x.length * 2))
      this.y = new Float64Array(Math.max(n, this.y.length * 2))
    }
    for (let i = 0; i < n; i++) {
      this.x[i] = nearImage(xs[i], cx, period)
      this.y[i] = nearImage(ys[i], cy, period)
    }
  }
}

export function imagedGalaxies(list: readonly Galaxy[], cx: number, cy: number, period: number): readonly Galaxy[] {
  if (period <= 0) {
    return list
  }
  return list.map((g) => ({ ...g, cx: nearImage(g.cx, cx, period), cy: nearImage(g.cy, cy, period) }))
}

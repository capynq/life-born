import type { RGB } from '../../../base/math'
import type { Plate } from '../../look/plate'
import type { Body } from './body'

type Ramp = readonly RGB[]
const HALF = Math.PI / 2

/* A place on a rib: round, or from corner to corner. */
function turn(a: number, facets: number | undefined): readonly [number, number] {
  if (facets === undefined) {
    return [Math.sin(a), Math.cos(a)]
  }
  const f = (a / Math.PI + 0.5) * facets
  const [from, on] = [Math.floor(f), f % 1]
  const [b, c] = [(from / facets) * Math.PI - HALF, ((from + 1) / facets) * Math.PI - HALF]
  return [Math.sin(b) + (Math.sin(c) - Math.sin(b)) * on, Math.cos(b) + (Math.cos(c) - Math.cos(b)) * on]
}

/* A rib from her back to her keel; `far` those behind. */
function rib(p: Plate, body: Body, x: number, far: boolean, ink: Ramp): void {
  const { facets, ribbed } = body.plan
  const r = body.half(x) - (far ? 3 : 0)
  const mid = body.middle(x)
  const bulge = ribbed!.bulge * (far ? -0.88 : 1)
  const { left, top, w, h } = p.box
  if (r < 6 || Math.max(x, x + bulge) + 10 < left || Math.min(x, x + bulge) - 2 > left + w || mid + r < top || mid - r > top + h) {
    return
  }
  const wide = far ? 4 : 6
  const [from, to] = [Math.max(-HALF, Math.asin(Math.max(-1, (top - 2 - mid) / r))), Math.min(HALF, Math.asin(Math.min(1, (top + h + 2 - mid) / r)))]
  const step = 0.7 / r
  const last = facets === undefined ? to : HALF
  for (let k = facets === undefined ? Math.floor((from + HALF) / step) : 0; k * step - HALF < last; k++) {
    const a = k * step - HALF
    const [q, c] = turn(a, facets)
    for (let e = 0; e < wide; e++) {
      if (far) {
        p.put(x + c * bulge + e, mid + q * r, ink[1], 0.3, -q, 0.5)
      } else {
        p.put(x + c * bulge + e, mid + q * r, ink[e < 1 || e > 4 ? 1 : 3], (e - 2.5) * 0.3, q, 0.7 * c + 0.2)
      }
    }
  }
}

/* What her ribs carry: the ribs themselves as far as `end`, and the lengths between them. */
export function cage(p: Plate, body: Body, end: number, far: boolean, ink: Ramp): void {
  const { plan: { ribs, ribbed }, x0, x1 } = body
  if (ribbed === undefined || ribbed === null || end <= x0) {
    return
  }
  const to = Math.min(end, x1)
  for (const x of ribs.slice(far ? 2 : 1, -1)) {
    if (x <= to) {
      rib(p, body, x, far, ink)
      if (ribbed.twin === true) {
        rib(p, body, x + 11, far, ink)
      }
    }
  }
  const { left, top, w, h } = p.box
  const over = Math.ceil(Math.abs(ribbed.bulge)) + 1
  for (const v of ribbed.long) {
    if (far && Math.abs(v) > 1.2) {
      continue
    }
    const [q, c] = [Math.sin(v), Math.cos(v)]
    for (let x = Math.max(ribs[1], left - over); x < Math.min(to - 2, left + w + over); x++) {
      const r = body.half(x)
      const y = body.middle(x) + q * r * (far ? 0.93 : 1)
      if (y < top - 4 || y > top + h) {
        continue
      }
      for (let e = 0; e < (far ? 3 : 4); e++) {
        if (far) {
          p.put(x - ribbed.bulge * 0.7, y + e, ink[1], 0, -0.4, 0.5)
        } else {
          p.put(x + c * ribbed.bulge, y + e, ink[2], 0, q + (e - 1.5) * 0.3, c)
        }
      }
    }
  }
}

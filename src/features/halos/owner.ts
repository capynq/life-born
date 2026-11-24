import type { Region } from '../../engine/region'
import { wrapDelta } from '../../sim/period'
import type { HaloRecord } from './model'

export const NO_OWNER = -1

export interface HaloAnchors {
  count: number
  x: Float64Array
  y: Float64Array
  rt: Float64Array
}

export function anchorsOf(region: Region, records: readonly HaloRecord[]): HaloAnchors {
  const { bodies } = region
  const count = records.length
  const anchors: HaloAnchors = { count, x: new Float64Array(count), y: new Float64Array(count), rt: new Float64Array(count) }
  records.forEach((rec, k) => {
    const a = bodies.indexOf(rec.anchorId)
    if (a >= 0) {
      anchors.x[k] = bodies.x[a]
      anchors.y[k] = bodies.y[a]
      anchors.rt[k] = rec.r_t
    }
  })
  return anchors
}

/* A point belongs to the halo it sits deepest in: the smallest d / r_t below reach, with d wrapped in a periodic box. Records are in uid order and only a strictly smaller ratio wins, so a tie goes to the older halo and nested or overlapping halos never share a body. A halo whose anchor is gone owns nothing. */
export function ownerAt(anchors: HaloAnchors, x: number, y: number, size: number, reach: number): number {
  let best = NO_OWNER
  let bestQ2 = reach * reach
  for (let k = 0; k < anchors.count; k++) {
    const rt = anchors.rt[k]
    if (!(rt > 0)) {
      continue
    }
    const dx = size > 0 ? wrapDelta(x - anchors.x[k], size) : x - anchors.x[k]
    const dy = size > 0 ? wrapDelta(y - anchors.y[k], size) : y - anchors.y[k]
    const q2 = (dx * dx + dy * dy) / (rt * rt)
    if (q2 < bestQ2) {
      best = k
      bestQ2 = q2
    }
  }
  return best
}

export function ownersOf(region: Region, records: readonly HaloRecord[], reach: number, wanted: (kind: number) => boolean): Int32Array {
  const { bodies } = region
  const size = region.period()?.size ?? 0
  const anchors = anchorsOf(region, records)
  const owners = new Int32Array(bodies.count).fill(NO_OWNER)
  for (let i = 0; i < bodies.count; i++) {
    if (wanted(bodies.kind[i])) {
      owners[i] = ownerAt(anchors, bodies.x[i], bodies.y[i], size, reach)
    }
  }
  return owners
}

import { GALAXY_A } from '../../config'
import type { Region } from '../../engine/region'
import { wrapDelta } from '../../sim/period'
import { galaxyA } from '../galaxyA'
import type { HaloRecord } from './model'

export function mergeReach(a: HaloRecord, b: HaloRecord): number {
  return GALAXY_A.mergeReach * (a.r_t + b.r_t)
}

export function nearestOffset(region: Region, a: HaloRecord, b: HaloRecord): { dx: number; dy: number } {
  const { bodies } = region
  const ia = bodies.indexOf(a.anchorId)
  const ib = bodies.indexOf(b.anchorId)
  const rawX = bodies.x[ib] - bodies.x[ia]
  const rawY = bodies.y[ib] - bodies.y[ia]
  const size = galaxyA(region) ? region.period()?.size ?? 0 : 0
  if (size > 0) {
    return { dx: wrapDelta(rawX, size), dy: wrapDelta(rawY, size) }
  }
  return { dx: rawX, dy: rawY }
}

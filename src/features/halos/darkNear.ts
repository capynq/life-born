import { SMBH } from '../../config'
import type { Region } from '../../engine/region'
import type { Bodies } from '../../sim/bodies'
import { massWithin, type MassGrid } from '../../sim/neighbors'
import { wrapDelta } from '../../sim/period'
import { enclosedFraction, haloRecords, haloStateOf } from './model'

export interface HaloView {
  uid: number
  index: number
  M: number
  rt: number
  x: number
  y: number
  vx: number
  vy: number
}

export function haloViews(region: Region): HaloView[] {
  if (!region.installed.includes('halos')) {
    return []
  }
  const { bodies } = region
  const views: HaloView[] = []
  for (const rec of haloRecords(region)) {
    const index = bodies.indexOf(rec.anchorId)
    if (index < 0 || !(rec.M > 0)) {
      continue
    }
    views.push({
      uid: rec.uid,
      index,
      M: rec.M,
      rt: rec.r_t,
      x: bodies.x[index],
      y: bodies.y[index],
      vx: bodies.vx[index],
      vy: bodies.vy[index],
    })
  }
  return views
}

export function haloShare(view: HaloView, x: number, y: number, radius: number, size = 0): number {
  const d = size === 0 ? Math.hypot(view.x - x, view.y - y) : Math.hypot(wrapDelta(view.x - x, size), wrapDelta(view.y - y, size))
  if (d >= radius + view.rt) {
    return 0
  }
  return view.M * enclosedFraction(Math.max(d, radius) / view.rt)
}

export function darkMassNear(views: readonly HaloView[], grid: MassGrid, bodies: Bodies, x: number, y: number, radius: number, size = 0): number {
  let total = massWithin(grid, bodies, x, y, radius)
  for (const view of views) {
    total += haloShare(view, x, y, radius, size)
  }
  return total
}

export function starburstFactor(region: Region, x: number, y: number): number {
  const factor = SMBH.shockCooling
  if (factor === 1 || !region.installed.includes('halos')) {
    return 1
  }
  const state = haloStateOf(region)
  if (state.encounters.length === 0) {
    return 1
  }
  const { bodies } = region
  const size = region.period()?.size ?? 0
  for (const encounter of state.encounters) {
    const host = state.records.find((rec) => rec.uid === encounter.hostUid)
    if (host === undefined) {
      continue
    }
    const a = bodies.indexOf(host.anchorId)
    const dx = size === 0 ? x - bodies.x[a] : wrapDelta(x - bodies.x[a], size)
    const dy = size === 0 ? y - bodies.y[a] : wrapDelta(y - bodies.y[a], size)
    if (a >= 0 && Math.hypot(dx, dy) < host.r_t) {
      return factor
    }
  }
  return 1
}

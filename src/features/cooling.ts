import { COOLING, STAR_FORMATION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { dampAlongLine, dampRelativeVelocity } from '../sim/merge'
import { buildMassGrid, membersInto, pairsWithin } from '../sim/neighbors'
import { toNearestImage, wrapDelta, type Period } from '../sim/period'
import { Kind } from '../sim/bodies'
import type { Bodies } from '../sim/bodies'
import { isSettledDust } from './accretion'
import { depositGas, feedbackMask, meanVelocityAt } from './gasGrid'
import { darkMassNear, haloViews, starburstFactor, type HaloView } from './halos/darkNear'
import { enclosedFraction } from './halos/model'

/* The drag kicks of one cooling pass, in gas order, held flat: kick k moves gas[k] by (dvx[k], dvy[k]) against the dark grains members[memberStart[k], memberStart[k + 1]) and the halos anchorView[anchorStart[k], anchorStart[k + 1]) with their shares. */
interface DragKicks {
  count: number
  gas: Int32Array
  dvx: Float64Array
  dvy: Float64Array
  darkMass: Float64Array
  memberStart: Int32Array
  members: Int32Array
  anchorStart: Int32Array
  anchorView: Int32Array
  anchorShare: Float64Array
}

const drag: DragKicks = {
  count: 0,
  gas: new Int32Array(64),
  dvx: new Float64Array(64),
  dvy: new Float64Array(64),
  darkMass: new Float64Array(64),
  memberStart: new Int32Array(65),
  members: new Int32Array(256),
  anchorStart: new Int32Array(65),
  anchorView: new Int32Array(64),
  anchorShare: new Float64Array(64),
}

function growKicks(need: number): void {
  if (drag.gas.length >= need) {
    return
  }
  const capacity = Math.max(need, drag.gas.length * 2)
  const grownI = (a: Int32Array, n: number): Int32Array => {
    const next = new Int32Array(n)
    next.set(a)
    return next
  }
  const grownF = (a: Float64Array, n: number): Float64Array => {
    const next = new Float64Array(n)
    next.set(a)
    return next
  }
  drag.gas = grownI(drag.gas, capacity)
  drag.dvx = grownF(drag.dvx, capacity)
  drag.dvy = grownF(drag.dvy, capacity)
  drag.darkMass = grownF(drag.darkMass, capacity)
  drag.memberStart = grownI(drag.memberStart, capacity + 1)
  drag.anchorStart = grownI(drag.anchorStart, capacity + 1)
}

function pushAnchor(at: number, view: number, share: number): void {
  if (at === drag.anchorView.length) {
    const nextView = new Int32Array(at * 2)
    nextView.set(drag.anchorView)
    drag.anchorView = nextView
    const nextShare = new Float64Array(at * 2)
    nextShare.set(drag.anchorShare)
    drag.anchorShare = nextShare
  }
  drag.anchorView[at] = view
  drag.anchorShare[at] = share
}

/* haloShare, with halos clear of reach + r_t by the squared distance skipped before the hypot */
function shareNear(view: HaloView, reach2: number, x: number, y: number, radius: number, size: number): number {
  const dx = size === 0 ? view.x - x : wrapDelta(view.x - x, size)
  const dy = size === 0 ? view.y - y : wrapDelta(view.y - y, size)
  if (dx * dx + dy * dy > reach2) {
    return 0
  }
  const d = Math.hypot(dx, dy)
  if (d >= radius + view.rt) {
    return 0
  }
  return view.M * enclosedFraction(Math.max(d, radius) / view.rt)
}

function haloDragKicks(bodies: Bodies, dt: number, views: readonly HaloView[], period: Period | null): DragKicks {
  const radius = STAR_FORMATION.darkRadius
  const size = period === null ? 0 : period.size
  const grid = buildMassGrid(bodies, Kind.DarkMatter, radius, period)
  const fraction = 1 - Math.exp(-COOLING.haloDrag * dt)
  const radial = COOLING.haloDragMode === 'radial'
  const reach2 = new Float64Array(views.length)
  for (let v = 0; v < views.length; v++) {
    const reach = radius + views[v].rt
    reach2[v] = reach * reach * (1 + 1e-9)
  }
  const { mass: bm, vx: bvx, vy: bvy, x: bx, y: by } = bodies
  let count = 0
  let memberEnd = 0
  let anchorEnd = 0
  for (let i = 0; i < bodies.count; i++) {
    if (!isSettledDust(bodies, i)) {
      continue
    }
    growKicks(count + 1)
    const xi = bx[i]
    const yi = by[i]
    const first = memberEnd
    const last = !grid.touches(xi, yi)
      ? first
      : membersInto(grid, bodies, xi, yi, radius, drag.members, first, (grown) => {
          drag.members = grown
        })
    const members = drag.members
    let mass = 0
    let px = 0
    let py = 0
    let mx = 0
    let my = 0
    for (let p = first; p < last; p++) {
      const k = members[p]
      mass += bm[k]
      px += bm[k] * bvx[k]
      py += bm[k] * bvy[k]
      mx += bm[k] * (size === 0 ? bx[k] : xi + wrapDelta(bx[k] - xi, size))
      my += bm[k] * (size === 0 ? by[k] : yi + wrapDelta(by[k] - yi, size))
    }
    const firstAnchor = anchorEnd
    for (let v = 0; v < views.length; v++) {
      const view = views[v]
      const share = shareNear(view, reach2[v], xi, yi, radius, size)
      if (share > 0) {
        pushAnchor(anchorEnd++, v, share)
        mass += share
        px += share * view.vx
        py += share * view.vy
        mx += share * (size === 0 ? view.x : xi + wrapDelta(view.x - xi, size))
        my += share * (size === 0 ? view.y : yi + wrapDelta(view.y - yi, size))
      }
    }
    if (mass <= 0 || mass < COOLING.haloDragMinDark) {
      anchorEnd = firstAnchor
      continue
    }
    let dvx = (px / mass - bodies.vx[i]) * fraction
    let dvy = (py / mass - bodies.vy[i]) * fraction
    if (radial) {
      const rx = mx / mass - bodies.x[i]
      const ry = my / mass - bodies.y[i]
      const d = Math.hypot(rx, ry)
      if (d === 0) {
        anchorEnd = firstAnchor
        continue
      }
      const along = (dvx * rx + dvy * ry) / d
      dvx = (along * rx) / d
      dvy = (along * ry) / d
    }
    drag.gas[count] = i
    drag.dvx[count] = dvx
    drag.dvy[count] = dvy
    drag.darkMass[count] = mass
    drag.memberStart[count] = first
    drag.anchorStart[count] = firstAnchor
    memberEnd = last
    count++
    drag.memberStart[count] = memberEnd
    drag.anchorStart[count] = anchorEnd
  }
  drag.count = count
  return drag
}

export function applyHaloDrag(region: Region, dt: number): void {
  if (COOLING.haloDrag <= 0) {
    return
  }
  const { bodies } = region
  const views = haloViews(region)
  const kicks = haloDragKicks(bodies, dt, views, region.period())
  const { members, anchorView, anchorShare } = kicks
  for (let n = 0; n < kicks.count; n++) {
    const gas = kicks.gas[n]
    const dvx = kicks.dvx[n]
    const dvy = kicks.dvy[n]
    const darkMass = kicks.darkMass[n]
    const m = bodies.mass[gas]
    bodies.vx[gas] += dvx
    bodies.vy[gas] += dvy
    const ax = (-m * dvx) / darkMass
    const ay = (-m * dvy) / darkMass
    for (let p = kicks.memberStart[n]; p < kicks.memberStart[n + 1]; p++) {
      const k = members[p]
      bodies.vx[k] += ax
      bodies.vy[k] += ay
    }
    const scale = -m / darkMass
    for (let p = kicks.anchorStart[n]; p < kicks.anchorStart[n + 1]; p++) {
      const view = views[anchorView[p]]
      const share = anchorShare[p]
      bodies.vx[view.index] += (scale * dvx * share) / view.M
      bodies.vy[view.index] += (scale * dvy * share) / view.M
    }
  }
}

function coolPairs(region: Region, dt: number, include: (index: number) => boolean): void {
  const { bodies } = region
  const period = region.period()
  const size = period === null ? 0 : period.size
  const pairs = pairsWithin(bodies, include, COOLING.radius, period)
  const minDark = COOLING.minDarkMass
  const dark = minDark > 0 ? buildMassGrid(bodies, Kind.DarkMatter, STAR_FORMATION.darkRadius, period) : null
  const views = haloViews(region)
  const alongLine = period !== null
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    if (size > 0) {
      toNearestImage(bodies, j, bodies.x[i], bodies.y[i], size)
    }
    const mx = (bodies.x[i] + bodies.x[j]) / 2
    const my = (bodies.y[i] + bodies.y[j]) / 2
    if (dark !== null && darkMassNear(views, dark, bodies, mx, my, STAR_FORMATION.darkRadius, size) < minDark) {
      continue
    }
    const r = Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i])
    const w = (1 - r / COOLING.radius) ** 2
    const boost = starburstFactor(region, mx, my)
    const fraction = 1 - Math.exp(-COOLING.rate * boost * w * dt)
    if (alongLine) {
      dampAlongLine(bodies, i, j, fraction)
    } else {
      dampRelativeVelocity(bodies, i, j, fraction)
    }
  }
}

export function coolGrid(
  bodies: Bodies,
  include: (index: number) => boolean,
  dt: number,
  cell: number = COOLING.cell,
  gridRate: number = COOLING.gridRate,
  period: Period | null = null,
): void {
  const grid = depositGas(bodies, include, cell, period)
  const fraction = 1 - Math.exp(-gridRate * dt)
  for (let i = 0; i < bodies.count; i++) {
    if (!include(i)) {
      continue
    }
    const [ux, uy] = meanVelocityAt(grid, bodies.x[i], bodies.y[i])
    bodies.vx[i] += (ux - bodies.vx[i]) * fraction
    bodies.vy[i] += (uy - bodies.vy[i]) * fraction
  }
}

export const coolingSystem: System = {
  id: 'cooling.damp',
  phase: 'post',
  order: 30,
  get rateHz(): number | undefined {
    return COOLING.rateHz > 0 ? COOLING.rateHz : undefined
  },
  update(region: Region, dt: number): void {
    const { bodies } = region
    const mask = feedbackMask(region)
    const include = (i: number): boolean => isSettledDust(bodies, i) && (mask === null || mask[i] === 0)
    if (COOLING.mode === 'grid') {
      coolGrid(bodies, include, dt, COOLING.cell, COOLING.gridRate, region.period())
    } else {
      coolPairs(region, dt, include)
    }
    applyHaloDrag(region, dt)
  },
}

export const coolingFeature: Feature = defineFeature({
  id: 'cooling',
  systems: [coolingSystem],
})

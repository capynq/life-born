import { COOLING, STAR_FORMATION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { dampRelativeVelocity } from '../sim/merge'
import { buildMassGrid, membersWithin, pairsWithin } from '../sim/neighbors'
import { Kind } from '../sim/bodies'
import type { Bodies } from '../sim/bodies'
import { isSettledDust } from './accretion'
import { depositGas, feedbackMask, meanVelocityAt } from './gasGrid'
import { darkMassNear, haloShare, haloViews, starburstFactor, type HaloView } from './halos/darkNear'

interface HaloDragKick {
  gas: number
  dvx: number
  dvy: number
  dark: Int32Array
  darkMass: number
  anchors: { view: HaloView; share: number }[]
}

function haloDragKicks(bodies: Bodies, dt: number, views: readonly HaloView[]): HaloDragKick[] {
  const radius = STAR_FORMATION.darkRadius
  const grid = buildMassGrid(bodies, Kind.DarkMatter, radius)
  const fraction = 1 - Math.exp(-COOLING.haloDrag * dt)
  const radial = COOLING.haloDragMode === 'radial'
  const kicks: HaloDragKick[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (!isSettledDust(bodies, i)) {
      continue
    }
    const members = membersWithin(grid, bodies, bodies.x[i], bodies.y[i], radius)
    let mass = 0
    let px = 0
    let py = 0
    let mx = 0
    let my = 0
    for (const k of members) {
      mass += bodies.mass[k]
      px += bodies.mass[k] * bodies.vx[k]
      py += bodies.mass[k] * bodies.vy[k]
      mx += bodies.mass[k] * bodies.x[k]
      my += bodies.mass[k] * bodies.y[k]
    }
    const anchors: { view: HaloView; share: number }[] = []
    for (const view of views) {
      const share = haloShare(view, bodies.x[i], bodies.y[i], radius)
      if (share > 0) {
        anchors.push({ view, share })
        mass += share
        px += share * view.vx
        py += share * view.vy
        mx += share * view.x
        my += share * view.y
      }
    }
    if (mass <= 0 || mass < COOLING.haloDragMinDark) {
      continue
    }
    let dvx = (px / mass - bodies.vx[i]) * fraction
    let dvy = (py / mass - bodies.vy[i]) * fraction
    if (radial) {
      const rx = mx / mass - bodies.x[i]
      const ry = my / mass - bodies.y[i]
      const d = Math.hypot(rx, ry)
      if (d === 0) {
        continue
      }
      const along = (dvx * rx + dvy * ry) / d
      dvx = (along * rx) / d
      dvy = (along * ry) / d
    }
    kicks.push({ gas: i, dvx, dvy, dark: members, darkMass: mass, anchors })
  }
  return kicks
}

export function applyHaloDrag(region: Region, dt: number): void {
  if (COOLING.haloDrag <= 0) {
    return
  }
  const { bodies } = region
  const kicks = haloDragKicks(bodies, dt, haloViews(region))
  for (const kick of kicks) {
    const { gas } = kick
    const m = bodies.mass[gas]
    bodies.vx[gas] += kick.dvx
    bodies.vy[gas] += kick.dvy
    const ax = (-m * kick.dvx) / kick.darkMass
    const ay = (-m * kick.dvy) / kick.darkMass
    for (const k of kick.dark) {
      bodies.vx[k] += ax
      bodies.vy[k] += ay
    }
    const scale = -m / kick.darkMass
    for (const { view, share } of kick.anchors) {
      bodies.vx[view.index] += (scale * kick.dvx * share) / view.M
      bodies.vy[view.index] += (scale * kick.dvy * share) / view.M
    }
  }
}

function coolPairs(region: Region, dt: number, include: (index: number) => boolean): void {
  const { bodies } = region
  const pairs = pairsWithin(bodies, include, COOLING.radius)
  const minDark = COOLING.minDarkMass
  const dark = minDark > 0 ? buildMassGrid(bodies, Kind.DarkMatter, STAR_FORMATION.darkRadius) : null
  const views = haloViews(region)
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    const mx = (bodies.x[i] + bodies.x[j]) / 2
    const my = (bodies.y[i] + bodies.y[j]) / 2
    if (dark !== null && darkMassNear(views, dark, bodies, mx, my, STAR_FORMATION.darkRadius) < minDark) {
      continue
    }
    const r = Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i])
    const w = (1 - r / COOLING.radius) ** 2
    const boost = starburstFactor(region, mx, my)
    const fraction = 1 - Math.exp(-COOLING.rate * boost * w * dt)
    dampRelativeVelocity(bodies, i, j, fraction)
  }
}

export function coolGrid(
  bodies: Bodies,
  include: (index: number) => boolean,
  dt: number,
  cell: number = COOLING.cell,
  gridRate: number = COOLING.gridRate,
): void {
  const grid = depositGas(bodies, include, cell)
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
      coolGrid(bodies, include, dt)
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

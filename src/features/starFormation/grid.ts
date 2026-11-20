import { COOLING, STAR_FORMATION } from '../../config'
import type { Region } from '../../engine/region'
import type { Bodies } from '../../sim/bodies'
import { isSettledDust } from '../accretion'
import { depositGas, feedbackMask, nearestNode, type GasGrid } from '../gasGrid'
import { applyAssemblies, gatherAssemblies, salpeterMass, type Conversion } from './assembly'

interface LocalStats {
  mass: Float64Array
  sigma: Float64Array
}

export function localStats(bodies: Bodies, pairs: Uint32Array): LocalStats {
  const n = bodies.count
  const mass = new Float64Array(n)
  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const sq = new Float64Array(n)
  const sigma = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    if (isSettledDust(bodies, i)) {
      mass[i] = bodies.mass[i]
      px[i] = bodies.mass[i] * bodies.vx[i]
      py[i] = bodies.mass[i] * bodies.vy[i]
    }
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    mass[i] += bodies.mass[j]
    px[i] += bodies.mass[j] * bodies.vx[j]
    py[i] += bodies.mass[j] * bodies.vy[j]
    mass[j] += bodies.mass[i]
    px[j] += bodies.mass[i] * bodies.vx[i]
    py[j] += bodies.mass[i] * bodies.vy[i]
  }
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      px[i] /= mass[i]
      py[i] /= mass[i]
    }
  }
  for (let i = 0; i < n; i++) {
    if (isSettledDust(bodies, i)) {
      const dx = bodies.vx[i] - px[i]
      const dy = bodies.vy[i] - py[i]
      sq[i] = bodies.mass[i] * (dx * dx + dy * dy)
    }
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    const dxi = bodies.vx[j] - px[i]
    const dyi = bodies.vy[j] - py[i]
    sq[i] += bodies.mass[j] * (dxi * dxi + dyi * dyi)
    const dxj = bodies.vx[i] - px[j]
    const dyj = bodies.vy[i] - py[j]
    sq[j] += bodies.mass[i] * (dxj * dxj + dyj * dyj)
  }
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      sigma[i] = Math.sqrt(sq[i] / mass[i])
    }
  }
  return { mass, sigma }
}

function chooseConversions(region: Region, grid: GasGrid, free: (index: number) => boolean, dt: number): Conversion[] {
  const { bodies } = region
  const probability = 1 - Math.exp(-(STAR_FORMATION.efficiency * dt) / STAR_FORMATION.timescale)
  const floor = STAR_FORMATION.gridDensity * grid.cell * grid.cell
  const conversions: Conversion[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (!free(i)) {
      continue
    }
    const slot = nearestNode(grid, bodies.x[i], bodies.y[i])
    if (slot === undefined) {
      continue
    }
    const mass = grid.mass[slot]
    const mvx = grid.px[slot] / mass
    const mvy = grid.py[slot] / mass
    const sigma = Math.sqrt(Math.max(0, grid.sq[slot] / mass - (mvx * mvx + mvy * mvy)))
    if (mass < floor || sigma > STAR_FORMATION.maxDispersion) {
      continue
    }
    if (region.rng.next() >= probability) {
      continue
    }
    const target = salpeterMass(region.rng.next(), STAR_FORMATION.imfMinMass, STAR_FORMATION.maxStarMass, STAR_FORMATION.salpeterSlope)
    conversions.push({ id: bodies.id[i], target })
  }
  return conversions
}

export function formGrid(region: Region, dt: number): void {
  const { bodies } = region
  const mask = feedbackMask(region)
  const free = (i: number): boolean => isSettledDust(bodies, i) && (mask === null || mask[i] === 0)
  const grid = depositGas(bodies, free, COOLING.cell, region.period())
  const conversions = chooseConversions(region, grid, free, dt)
  if (conversions.length === 0) {
    return
  }
  applyAssemblies(region, gatherAssemblies(region, conversions, free), 'grid')
}

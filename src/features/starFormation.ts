import { COOLING, DISCS, STAR_FORMATION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, type Bodies } from '../sim/bodies'
import { buildMassGrid, CellGrid, membersWithin, pairsWithin } from '../sim/neighbors'
import { toNearestImage, wrapDelta } from '../sim/period'
import { hash32 } from '../sim/rng'
import { ignite, isSettledDust } from './accretion'
import { darkMassNear, haloViews } from './halos/darkNear'
import { depositGas, feedbackMask, nearestNode, nodeAt, nodeKey, type GasGrid } from './gasGrid'
import { gasNodes, type GasNodes } from './pressure'
import { noteAssembledStar, noteBirth, type BirthPath } from './starLedger'
import { setFuel } from './stellarFuel'

interface LocalStats {
  mass: Float64Array
  sigma: Float64Array
}

interface Conversion {
  id: number
  target: number
}

interface Assembly {
  ids: number[]
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}

export function salpeterMass(u: number, lo: number, hi: number, slope: number): number {
  const e = 1 - slope
  const a = lo ** e
  const b = hi ** e
  return (a + u * (b - a)) ** (1 / e)
}

function localStats(bodies: Bodies, pairs: Uint32Array): LocalStats {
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

function freeNear(region: Region, wrapped: CellGrid, seedIndex: number, radius: number, used: Set<number>, size: number): { j: number; d: number }[] {
  const { bodies } = region
  const near: { j: number; d: number }[] = []
  for (const j of membersWithin(wrapped, bodies, bodies.x[seedIndex], bodies.y[seedIndex], radius)) {
    if (j === seedIndex || used.has(bodies.id[j])) {
      continue
    }
    toNearestImage(bodies, j, bodies.x[seedIndex], bodies.y[seedIndex], size)
    near.push({ j, d: Math.hypot(bodies.x[j] - bodies.x[seedIndex], bodies.y[j] - bodies.y[seedIndex]) })
  }
  return near
}

function gatherAssemblies(region: Region, conversions: Conversion[], free: (index: number) => boolean, radius: number = STAR_FORMATION.gatherRadius): Assembly[] {
  const { bodies } = region
  const period = region.period()
  const wrapped = period === null ? null : new CellGrid(bodies, free, radius, period)
  const bins = new Map<number, number[]>()
  for (let i = 0; i < bodies.count; i++) {
    if (wrapped !== null || !free(i)) {
      continue
    }
    const key = nodeKey(Math.floor(bodies.x[i] / radius), Math.floor(bodies.y[i] / radius))
    const bin = bins.get(key)
    if (bin) {
      bin.push(i)
    } else {
      bins.set(key, [i])
    }
  }
  const used = new Set<number>()
  const assemblies: Assembly[] = []
  for (const { id, target } of conversions) {
    if (used.has(id)) {
      continue
    }
    const seedIndex = bodies.indexOf(id)
    const members = [seedIndex]
    let mass = bodies.mass[seedIndex]
    if (mass < target) {
      const ix = Math.floor(bodies.x[seedIndex] / radius)
      const iy = Math.floor(bodies.y[seedIndex] / radius)
      const near: { j: number; d: number }[] = wrapped === null || period === null ? [] : freeNear(region, wrapped, seedIndex, radius, used, period.size)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of bins.get(nodeKey(ix + dx, iy + dy)) ?? []) {
            if (j === seedIndex || used.has(bodies.id[j])) {
              continue
            }
            const d = Math.hypot(bodies.x[j] - bodies.x[seedIndex], bodies.y[j] - bodies.y[seedIndex])
            if (d < radius) {
              near.push({ j, d })
            }
          }
        }
      }
      near.sort((p, q) => p.d - q.d || bodies.id[p.j] - bodies.id[q.j])
      for (const { j } of near) {
        if (mass >= target) {
          break
        }
        members.push(j)
        mass += bodies.mass[j]
      }
    }
    let total = 0
    let mx = 0
    let my = 0
    let px = 0
    let py = 0
    const ids: number[] = []
    for (const m of members) {
      const w = bodies.mass[m]
      total += w
      mx += w * bodies.x[m]
      my += w * bodies.y[m]
      px += w * bodies.vx[m]
      py += w * bodies.vy[m]
      ids.push(bodies.id[m])
      used.add(bodies.id[m])
    }
    assemblies.push({ ids, x: mx / total, y: my / total, vx: px / total, vy: py / total, mass: total })
  }
  return assemblies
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

function applyAssemblies(region: Region, assemblies: Assembly[], path: BirthPath): void {
  const { bodies } = region
  for (const assembly of assemblies) {
    for (const id of assembly.ids) {
      region.removeBody(bodies.indexOf(id))
    }
    const id = region.addBody({
      kind: Kind.Star,
      x: assembly.x,
      y: assembly.y,
      vx: assembly.vx,
      vy: assembly.vy,
      mass: assembly.mass,
    })
    bodies.seed[bodies.indexOf(id)] = hash32(region.seed, id)
    setFuel(region, id, 0)
    noteAssembledStar(region, assembly.ids.length, assembly.mass)
    noteBirth(region, path, assembly.mass, assembly.x, assembly.y)
    region.events.emit('starBorn', { id, x: assembly.x, y: assembly.y, mass: assembly.mass })
  }
}

function jeansUnstable(nodes: GasNodes, G: number, cell: number): Uint8Array {
  const { grid, coords, hot, sound } = nodes
  const n = grid.mass.length
  const unstable = new Uint8Array(n)
  const ux = new Float64Array(n)
  const uy = new Float64Array(n)
  for (let s = 0; s < n; s++) {
    ux[s] = grid.px[s] / grid.mass[s]
    uy[s] = grid.py[s] / grid.mass[s]
  }
  for (let s = 0; s < n; s++) {
    if (hot[s] === 1) {
      continue
    }
    const c = sound[s]
    if (!((G * grid.mass[s]) / cell > STAR_FORMATION.jeansFactor * c * c)) {
      continue
    }
    const [ix, iy] = coords[s]
    const right = nodeAt(grid, ix + 1, iy)
    const left = nodeAt(grid, ix - 1, iy)
    const up = nodeAt(grid, ix, iy + 1)
    const down = nodeAt(grid, ix, iy - 1)
    const dudx = ((right === undefined ? ux[s] : ux[right]) - (left === undefined ? ux[s] : ux[left])) / (2 * cell)
    const dvdy = ((up === undefined ? uy[s] : uy[up]) - (down === undefined ? uy[s] : uy[down])) / (2 * cell)
    unstable[s] = dudx + dvdy < 0 ? 1 : 0
  }
  return unstable
}

function formJeans(region: Region, dt: number): void {
  const { bodies } = region
  const nodes = gasNodes(region)
  const unstable = jeansUnstable(nodes, region.config.G, nodes.grid.cell)
  const probability = 1 - Math.exp(-(STAR_FORMATION.efficiency * dt) / STAR_FORMATION.timescale)
  const conversions: Conversion[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (!isSettledDust(bodies, i)) {
      continue
    }
    const slot = nearestNode(nodes.grid, bodies.x[i], bodies.y[i])
    if (slot === undefined || unstable[slot] === 0) {
      continue
    }
    if (region.rng.next() >= probability) {
      continue
    }
    const target = salpeterMass(region.rng.next(), STAR_FORMATION.imfMinMass, STAR_FORMATION.maxStarMass, STAR_FORMATION.salpeterSlope)
    conversions.push({ id: bodies.id[i], target })
  }
  if (conversions.length === 0) {
    return
  }
  const free = (i: number): boolean => {
    if (!isSettledDust(bodies, i)) {
      return false
    }
    const slot = nearestNode(nodes.grid, bodies.x[i], bodies.y[i])
    return slot === undefined || nodes.hot[slot] === 0
  }
  applyAssemblies(region, gatherAssemblies(region, conversions, free), 'jeans')
}

const formationSystem: System = {
  id: 'starFormation.form',
  phase: 'post',
  order: 40,
  rateHz: 4,
  update(region: Region, dt: number): void {
    if (STAR_FORMATION.mode === 'grid') {
      formGrid(region, dt)
      return
    }
    if (STAR_FORMATION.mode === 'jeans') {
      formJeans(region, dt)
      return
    }
    const { bodies } = region
    const mask = feedbackMask(region)
    const period = region.period()
    const pairs = pairsWithin(
      bodies,
      (i) => isSettledDust(bodies, i) && (mask === null || mask[i] === 0),
      STAR_FORMATION.radius,
      period,
    )
    const { mass, sigma } = localStats(bodies, pairs)
    const probability = 1 - Math.exp(-dt / STAR_FORMATION.timescale)
    const minDark = STAR_FORMATION.minDarkMass
    const dark = minDark > 0 ? buildMassGrid(bodies, Kind.DarkMatter, STAR_FORMATION.darkRadius, period) : null
    const views = dark !== null ? haloViews(region) : []
    for (let i = 0; i < bodies.count; i++) {
      if (!isSettledDust(bodies, i)) {
        continue
      }
      const draw = region.rng.next()
      const eligible =
        mass[i] >= STAR_FORMATION.densityMass &&
        sigma[i] <= STAR_FORMATION.maxDispersion &&
        bodies.mass[i] >= STAR_FORMATION.minStarMass &&
        (mask === null || mask[i] === 0)
      if (
        eligible &&
        draw < probability &&
        (dark === null || darkMassNear(views, dark, bodies, bodies.x[i], bodies.y[i], STAR_FORMATION.darkRadius, period?.size ?? 0) >= minDark)
      ) {
        ignite(region, i, 'pairs')
      }
    }
  },
}

interface DiscFlow {
  mass: Float64Array
  sigma: Float64Array
  spin: Float64Array
}

/* Around each grain, a mass-weighted least-squares fit of the gas velocity within the radius to a linear flow v = u + A (r - g): `spin` is the flow's vorticity A10 - A01 and `sigma` the rms scatter about the fitted flow, so rotation and shear are not counted as random motion. Neighbours spread nearly along a line (det < 0.05 trace²) give no spin. */
function discFlow(bodies: Bodies, include: (index: number) => boolean, pairs: Uint32Array, size: number): DiscFlow {
  const n = bodies.count
  const m = new Float64Array(n)
  const sx = new Float64Array(n)
  const sy = new Float64Array(n)
  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const sxx = new Float64Array(n)
  const sxy = new Float64Array(n)
  const syy = new Float64Array(n)
  const cxx = new Float64Array(n)
  const cxy = new Float64Array(n)
  const cyx = new Float64Array(n)
  const cyy = new Float64Array(n)
  const kk = new Float64Array(n)
  const { x, y, vx, vy, mass } = bodies
  for (let i = 0; i < n; i++) {
    if (include(i)) {
      m[i] = mass[i]
      px[i] = mass[i] * vx[i]
      py[i] = mass[i] * vy[i]
      kk[i] = mass[i] * (vx[i] * vx[i] + vy[i] * vy[i])
    }
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    const dx = size > 0 ? wrapDelta(x[j] - x[i], size) : x[j] - x[i]
    const dy = size > 0 ? wrapDelta(y[j] - y[i], size) : y[j] - y[i]
    const mi = mass[i]
    const mj = mass[j]
    m[i] += mj
    sx[i] += mj * dx
    sy[i] += mj * dy
    px[i] += mj * vx[j]
    py[i] += mj * vy[j]
    sxx[i] += mj * dx * dx
    sxy[i] += mj * dx * dy
    syy[i] += mj * dy * dy
    cxx[i] += mj * vx[j] * dx
    cxy[i] += mj * vx[j] * dy
    cyx[i] += mj * vy[j] * dx
    cyy[i] += mj * vy[j] * dy
    kk[i] += mj * (vx[j] * vx[j] + vy[j] * vy[j])
    m[j] += mi
    sx[j] -= mi * dx
    sy[j] -= mi * dy
    px[j] += mi * vx[i]
    py[j] += mi * vy[i]
    sxx[j] += mi * dx * dx
    sxy[j] += mi * dx * dy
    syy[j] += mi * dy * dy
    cxx[j] -= mi * vx[i] * dx
    cxy[j] -= mi * vx[i] * dy
    cyx[j] -= mi * vy[i] * dx
    cyy[j] -= mi * vy[i] * dy
    kk[j] += mi * (vx[i] * vx[i] + vy[i] * vy[i])
  }
  const sigma = new Float64Array(n)
  const spin = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const M = m[i]
    if (!(M > 0)) {
      continue
    }
    const gx = sx[i] / M
    const gy = sy[i] / M
    const ux = px[i] / M
    const uy = py[i] / M
    const Sxx = sxx[i] - M * gx * gx
    const Sxy = sxy[i] - M * gx * gy
    const Syy = syy[i] - M * gy * gy
    const Cxx = cxx[i] - M * ux * gx
    const Cxy = cxy[i] - M * ux * gy
    const Cyx = cyx[i] - M * uy * gx
    const Cyy = cyy[i] - M * uy * gy
    const scatter = kk[i] - M * (ux * ux + uy * uy)
    const det = Sxx * Syy - Sxy * Sxy
    if (!(det > 0.05 * (Sxx + Syy) * (Sxx + Syy))) {
      sigma[i] = Math.sqrt(Math.max(0, scatter) / M)
      continue
    }
    const a00 = (Cxx * Syy - Cxy * Sxy) / det
    const a01 = (Cxy * Sxx - Cxx * Sxy) / det
    const a10 = (Cyx * Syy - Cyy * Sxy) / det
    const a11 = (Cyy * Sxx - Cyx * Sxy) / det
    const fitted = a00 * Cxx + a01 * Cxy + a10 * Cyx + a11 * Cyy
    sigma[i] = Math.sqrt(Math.max(0, scatter - fitted) / M)
    spin[i] = a10 - a01
  }
  return { mass: m, sigma, spin }
}

/* Disc star formation, in the box only. Settled gas in a cold rotating disc is too thin for the dense-gas rule, so it would pile up. A grain forms a star over DISCS.starTime when the gas within starRadius holds at least starMass, turns (|vorticity| >= starSpin), and is unstable for its own random motion by a Toomre-like test, sigma |vorticity| / (pi G Sigma) <= starQ. The star gathers free gas within starGather up to an IMF mass and starts at the gas's centre of mass with its mean velocity. */
export function formDiscStars(region: Region, dt: number): void {
  const period = region.period()
  if (period === null) {
    return
  }
  const { bodies } = region
  const mask = feedbackMask(region)
  const free = (i: number): boolean => isSettledDust(bodies, i) && (mask === null || mask[i] === 0)
  const radius = DISCS.starRadius
  const pairs = pairsWithin(bodies, free, radius, period)
  const flow = discFlow(bodies, free, pairs, period.size)
  const probability = 1 - Math.exp(-dt / DISCS.starTime)
  const piG = Math.PI * region.config.G
  const area = Math.PI * radius * radius
  const conversions: Conversion[] = []
  for (let i = 0; i < bodies.count; i++) {
    const M = flow.mass[i]
    if (!(M >= DISCS.starMass) || !free(i)) {
      continue
    }
    const spin = Math.abs(flow.spin[i])
    if (!(spin >= DISCS.starSpin) || (flow.sigma[i] * spin * area) / (piG * M) > DISCS.starQ) {
      continue
    }
    if (region.rng.next() >= probability) {
      continue
    }
    const target = salpeterMass(region.rng.next(), STAR_FORMATION.imfMinMass, STAR_FORMATION.maxStarMass, STAR_FORMATION.salpeterSlope)
    conversions.push({ id: bodies.id[i], target })
  }
  if (conversions.length === 0) {
    return
  }
  applyAssemblies(region, gatherAssemblies(region, conversions, free, DISCS.starGather), 'disc')
}

const discFormationSystem: System = {
  id: 'starFormation.disc',
  phase: 'post',
  order: 41,
  get rateHz(): number {
    return DISCS.starHz
  },
  update(region: Region, dt: number): void {
    formDiscStars(region, dt)
  },
}

export const discStarFormationFeature: Feature = defineFeature({
  id: 'starFormation.disc',
  systems: [discFormationSystem],
})

export const starFormationFeature: Feature = defineFeature({
  id: 'starFormation',
  systems: [formationSystem],
})

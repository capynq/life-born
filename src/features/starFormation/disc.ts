import { DISCS, STAR_FORMATION } from '../../config'
import type { Region } from '../../engine/region'
import type { Bodies } from '../../sim/bodies'
import { pairsWithin } from '../../sim/neighbors'
import { wrapDelta } from '../../sim/period'
import { isSettledDust } from '../accretion'
import { feedbackMask } from '../gasGrid'
import { applyAssemblies, gatherAssemblies, salpeterMass, type Conversion } from './assembly'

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

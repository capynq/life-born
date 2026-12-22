import { BakedTable } from './bakedTable'
import { BAYER4 } from './dither'

/* Schwarzschild photon orbits in units G = c = M = 1: u = 1/r obeys u'' = 3u^2 - u in the orbit angle phi, measured from the
   observer direction, with u(0) = 0 and u'(0) = 1/b. One table of u(phi) per impact parameter b, built once, serves every
   close-up size. The b grid is log-refined on both sides of b_crit = 3 sqrt 3 and never interpolated across it. */

export const B_CRIT = 3 * Math.sqrt(3)
export const R_ISCO = 6
export const R_DISC_OUT = 26
export const INCLINATION = (80 * Math.PI) / 180

const DPHI = 0.02
const SUBSTEPS = 5
const PHI_MAX = 3 * Math.PI + 4 * DPHI
export const N_PHI = Math.ceil(PHI_MAX / DPHI) + 1
const B_MIN = 0.02
const B_FINE = 12
const B_MAX = 30.5
const NEAR = 0.5
const NEAR_STEPS = 104
const NEAR_PER_DECADE = 16
const U_STOP_IN = 1
const U_STOP_OUT = -0.02
const U_FILL_IN = 2
const U_FILL_OUT = -1
/* Impact parameters integrated a slice. */
const ORBIT_SLICE = 2

export interface OrbitTable {
  b: Float64Array
  edge: number
  u: Float32Array
  phiEnd: Float64Array
}

function bGrid(): { b: Float64Array; edge: number } {
  const below: number[] = []
  const above: number[] = []
  for (let b = B_MIN; b < B_CRIT - NEAR; b += 0.05) {
    below.push(b)
  }
  for (let k = 0; k <= NEAR_STEPS; k++) {
    const d = NEAR * Math.pow(10, -k / NEAR_PER_DECADE)
    below.push(B_CRIT - d)
    above.push(B_CRIT + d)
  }
  for (let b = B_CRIT + NEAR + 0.05; b < B_FINE; b += 0.05) {
    above.push(b)
  }
  for (let b = B_FINE; b <= B_MAX + 1e-9; b += 0.1) {
    above.push(b)
  }
  below.sort((p, q) => p - q)
  above.sort((p, q) => p - q)
  return { b: Float64Array.from([...below, ...above]), edge: below.length }
}

function integrate(b: number, row: Float32Array, base: number): number {
  const h = DPHI / SUBSTEPS
  let u = 0
  let w = 1 / b
  let phi = 0
  let end = Number.NaN
  let fill = 0
  for (let j = 0; j < N_PHI; j++) {
    if (fill !== 0) {
      row[base + j] = fill
      continue
    }
    row[base + j] = u
    for (let s = 0; s < SUBSTEPS; s++) {
      const k1u = w
      const k1w = 3 * u * u - u
      const u2 = u + 0.5 * h * k1u
      const k2u = w + 0.5 * h * k1w
      const k2w = 3 * u2 * u2 - u2
      const u3 = u + 0.5 * h * k2u
      const k3u = w + 0.5 * h * k2w
      const k3w = 3 * u3 * u3 - u3
      const u4 = u + h * k3u
      const k4u = w + h * k3w
      const k4w = 3 * u4 * u4 - u4
      const un = u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u)
      w += (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)
      if (Number.isNaN(end) && un >= 0.5 && u < 0.5) {
        end = phi + (h * (0.5 - u)) / (un - u)
      }
      if (Number.isNaN(end) && un < 0 && u >= 0 && phi > 0) {
        end = phi + (h * u) / (u - un)
      }
      u = un
      phi += h
      if (u > U_STOP_IN) {
        fill = U_FILL_IN
        break
      }
      if (u < U_STOP_OUT) {
        fill = U_FILL_OUT
        break
      }
    }
  }
  return Number.isNaN(end) ? PHI_MAX : end
}

export function* bakeOrbits(): Generator<void, OrbitTable> {
  const { b, edge } = bGrid()
  const u = new Float32Array(b.length * N_PHI)
  const phiEnd = new Float64Array(b.length)
  for (let k = 0; k < b.length; k++) {
    phiEnd[k] = integrate(b[k], u, k * N_PHI)
    if (k % ORBIT_SLICE === ORBIT_SLICE - 1) {
      yield
    }
  }
  return { b, edge, u, phiEnd }
}

export const ORBITS = new BakedTable(bakeOrbits)

export function orbitTable(): OrbitTable {
  return ORBITS.get()
}

export function bracket(t: OrbitTable, b: number): number {
  let lo = b < B_CRIT ? 0 : t.edge
  let hi = b < B_CRIT ? t.edge - 1 : t.b.length - 1
  if (b <= t.b[lo]) {
    return lo
  }
  if (b >= t.b[hi]) {
    return hi - 1
  }
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t.b[mid] <= b) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return lo
}

function weightOf(t: OrbitTable, k: number, b: number): number {
  const w = (b - t.b[k]) / (t.b[k + 1] - t.b[k])
  return w < 0 ? 0 : w > 1 ? 1 : w
}

export function uAt(t: OrbitTable, k: number, wb: number, phi: number): number {
  const s = phi / DPHI
  const j = Math.floor(s)
  if (j + 1 >= N_PHI) {
    return U_FILL_OUT
  }
  const wp = s - j
  const r0 = k * N_PHI + j
  const r1 = r0 + N_PHI
  const a = t.u[r0] + (t.u[r0 + 1] - t.u[r0]) * wp
  const c = t.u[r1] + (t.u[r1 + 1] - t.u[r1]) * wp
  return a + (c - a) * wb
}

export function deflection(b: number): number {
  if (b <= B_CRIT) {
    return Infinity
  }
  if (b >= B_MAX) {
    const x = 1 / b
    return 4 * x + ((15 * Math.PI) / 4) * x * x + (128 / 3) * x * x * x + ((3465 * Math.PI) / 64) * x * x * x * x
  }
  const t = orbitTable()
  const k = bracket(t, b)
  const w = weightOf(t, k, b)
  return t.phiEnd[k] + (t.phiEnd[k + 1] - t.phiEnd[k]) * w - Math.PI
}

export interface DiscHit {
  order: number
  r: number
  azimuth: number
  doppler: number
}

export interface DiscView {
  cosI: number
  sinI: number
  uIn: number
  uOut: number
}

export function discView(inclination: number, rIn = R_ISCO, rOut = R_DISC_OUT): DiscView {
  return { cosI: Math.cos(inclination), sinI: Math.sin(inclination), uIn: 1 / rIn, uOut: 1 / rOut }
}

/* (a, beta) is the screen offset in M, a to the right, beta up, the disc axis projected up. The ray's orbit plane holds the
   observer direction o = (0, -sin i, cos i) and e = (a x + beta y_s) / b with y_s = (0, cos i, sin i); it meets the disc
   plane at phi_n = phi_0 + n pi with tan phi_0 = -cos i / (sin psi sin i). The emitter's L_z is -a sin i, so
   g = sqrt(1 - 3/r) / (1 + sense Omega a sin i), and doppler holds Omega a sin i. Without a sample position (sx, sy), the first crossing inside the disc is met; with one, the rim lets the ray pass by the Bayer threshold at that position. */
export function discCrossing(t: OrbitTable, v: DiscView, a: number, beta: number, out: DiscHit, sx = -1, sy = 0): boolean {
  const b = Math.hypot(a, beta)
  if (b < 1e-9 || b > R_DISC_OUT + 2.5) {
    return false
  }
  const cosPsi = a / b
  const sinPsi = beta / b
  const k = bracket(t, b)
  const wb = weightOf(t, k, b)
  const phi0 = Math.atan2(v.cosI, -sinPsi * v.sinI)
  let pick = -1
  let pickU = 0
  for (let n = 0; n < 3; n++) {
    const u = uAt(t, k, wb, phi0 + n * Math.PI)
    if (u >= v.uOut && u <= v.uIn) {
      if (u >= U_TAPER || sx < 0 || BAYER4[(sy & 3) * 4 + (sx & 3)] < discOpacity(1 / u)) {
        pick = n
        pickU = u
        break
      }
      if (pick < 0) {
        pick = n
        pickU = u
      }
    }
    if (u >= U_FILL_IN || u <= U_FILL_OUT) {
      break
    }
  }
  if (pick < 0) {
    return false
  }
  const phi = phi0 + pick * Math.PI
  const sp = Math.sin(phi)
  const cp = Math.cos(phi)
  out.order = pick
  out.r = 1 / pickU
  out.azimuth = Math.atan2(-cp * v.sinI + sp * sinPsi * v.cosI, sp * cosPsi)
  out.doppler = pickU * Math.sqrt(pickU) * a * v.sinI
  return true
}

/* The rim of the disc thins out: a ray meets the disc at radius r with probability discOpacity(r), decided by a Bayer threshold at the sample position, and otherwise passes through to its next crossing; with no later crossing it keeps the rim, which is then seen against the sky. */
export function discOpacity(r: number): number {
  return r <= R_TAPER ? 1 : Math.max(0, (R_DISC_OUT - r) / (R_DISC_OUT - R_TAPER))
}

export function redshift(r: number, doppler: number, sense: number): number {
  return Math.sqrt(Math.max(0, 1 - 3 / r)) / (1 + sense * doppler)
}

function pageThorne(r: number): number {
  if (r <= R_ISCO) {
    return 0
  }
  const x = Math.sqrt(r)
  const s3 = Math.sqrt(3)
  const s6 = Math.sqrt(6)
  const log = Math.log(((x + s3) * (s6 - s3)) / ((x - s3) * (s6 + s3)))
  return (x - s6 + (s3 / 2) * log) / ((r - 3) * r * r * x)
}

let fluxPeak = 0

/* Page-Thorne flux over its peak, times a taper whose log10 falls by TAPER_DROP decades at the rim along w^1.5 (w: 0 at R_TAPER, 1 at the rim). The earlier smoothstep taper fell without limit in log10 at the last annulus, which read as a hard straight edge on the near rim of a tilted disc. */
export const R_TAPER = 18
const U_TAPER = 1 / R_TAPER
export const TAPER_DROP = 2.4

export function discFlux(r: number): number {
  if (fluxPeak === 0) {
    for (let q = R_ISCO; q < 40; q += 0.01) {
      fluxPeak = Math.max(fluxPeak, pageThorne(q))
    }
  }
  if (r <= R_TAPER) {
    return pageThorne(r) / fluxPeak
  }
  const w = Math.min(1, (r - R_TAPER) / (R_DISC_OUT - R_TAPER))
  return (pageThorne(r) / fluxPeak) * Math.exp(-TAPER_DROP * Math.LN10 * w * Math.sqrt(w))
}

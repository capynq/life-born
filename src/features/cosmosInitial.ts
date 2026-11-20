import { COSMIC, COSMOS, GAME_SIM } from '../config'
import type { Feature } from '../engine/feature'
import { Kind } from '../sim/bodies'
import type { Rng } from '../sim/rng'
import { createBangFeature } from './bang'
import type { BangPlan } from './bang/plan'
import { cosmicHubble } from './fate'
import { feedState } from './cosmosFeed'
import { TWO_PI, wrapInto } from './cosmosBox'

export interface Mode {
  kx: number
  ky: number
  k: number
  amp: number
  phase: number
  growth: number
}

function latticePoints(rng: Rng, count: number, size: number): { x: Float64Array; y: Float64Array } {
  const nx = Math.max(1, Math.round(Math.sqrt(count)))
  const ny = Math.ceil(count / nx)
  const cells = nx * ny
  const order = new Int32Array(cells)
  for (let c = 0; c < cells; c++) {
    order[c] = c
  }
  for (let c = cells - 1; c > 0; c--) {
    const j = Math.floor(rng.next() * (c + 1))
    const swap = order[c]
    order[c] = order[j]
    order[j] = swap
  }
  const dx = size / nx
  const dy = size / ny
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  for (let k = 0; k < count; k++) {
    const c = order[k]
    const px = -0.5 * size + dx * ((c % nx) + 0.5) + rng.gaussian() * COSMOS.jitter * dx
    const py = -0.5 * size + dy * (Math.floor(c / nx) + 0.5) + rng.gaussian() * COSMOS.jitter * dy
    x[k] = wrapInto(px, 0, size)
    y[k] = wrapInto(py, 0, size)
  }
  return { x, y }
}

/* Zel'dovich modes that fit the box: wavevectors on the integer lattice with wavelengths in [minWave, maxWave], Rayleigh amplitudes, power per ln k as k^tilt (0: flat), rms contrast `delta`. Each mode moves with the growing mode of the thin sheet, d'' + 2 H d' = 2 pi G Sigma k d. */
export function drawModes(rng: Rng, G: number, surfaceDensity: number): Mode[] {
  const size = COSMOS.size
  const nMax = Math.ceil(size / COSMOS.minWave)
  const h0 = cosmicHubble(0)
  const modes: Mode[] = []
  for (let i = 0; i <= nMax; i++) {
    for (let j = -nMax; j <= nMax; j++) {
      if (i === 0 && j <= 0) {
        continue
      }
      const wave = size / Math.hypot(i, j)
      if (wave < COSMOS.minWave || wave > COSMOS.maxWave) {
        continue
      }
      const kx = (TWO_PI * i) / size
      const ky = (TWO_PI * j) / size
      const k = Math.hypot(kx, ky)
      const omega2 = TWO_PI * G * surfaceDensity * k
      const growth = -h0 + Math.sqrt(h0 * h0 + omega2)
      const rayleigh = Math.sqrt(-Math.log(Math.max(rng.next(), 1e-12)))
      modes.push({ kx, ky, k, amp: (rayleigh * Math.pow(k, 0.5 * COSMOS.tilt)) / (k * k), phase: TWO_PI * rng.next(), growth })
    }
  }
  let sumSq = 0
  for (const m of modes) {
    sumSq += 0.5 * (m.amp * m.k) ** 2
  }
  const scale = sumSq > 0 ? COSMOS.delta / Math.sqrt(sumSq) : 0
  for (const m of modes) {
    m.amp *= scale
  }
  return modes
}

/* Uniform dark matter and gas on jittered lattices filling the box, displaced by the modes, with no global spin and zero net momentum. */
export function planPeriodicCosmos(rng: Rng, gasCount: number, G: number): BangPlan {
  const size = COSMOS.size
  const dmCount = COSMOS.dmCount
  const total = dmCount + gasCount
  const totalMass = dmCount * COSMOS.dmMass + gasCount * COSMIC.gasMass
  const modes = drawModes(rng, G, totalMass / (size * size))
  const dm = latticePoints(rng, dmCount, size)
  const gas = latticePoints(rng, gasCount, size)
  const tx = new Float64Array(total)
  const ty = new Float64Array(total)
  const vx = new Float64Array(total)
  const vy = new Float64Array(total)
  const kind = new Uint8Array(total)
  const mass = new Float64Array(total)
  const place = (i: number, qx: number, qy: number, bodyKind: number, bodyMass: number): void => {
    let dx = 0
    let dy = 0
    let ux = 0
    let uy = 0
    for (const m of modes) {
      const s = m.amp * Math.sin(m.kx * qx + m.ky * qy + m.phase)
      const ex = m.kx / m.k
      const ey = m.ky / m.k
      dx += s * ex
      dy += s * ey
      ux += m.growth * s * ex
      uy += m.growth * s * ey
    }
    tx[i] = wrapInto(qx + dx, 0, size)
    ty[i] = wrapInto(qy + dy, 0, size)
    vx[i] = ux
    vy[i] = uy
    kind[i] = bodyKind
    mass[i] = bodyMass
  }
  for (let i = 0; i < dmCount; i++) {
    place(i, dm.x[i], dm.y[i], Kind.DarkMatter, COSMOS.dmMass)
  }
  for (let i = 0; i < gasCount; i++) {
    place(dmCount + i, gas.x[i], gas.y[i], Kind.Dust, COSMIC.gasMass)
  }
  let m = 0
  let px = 0
  let py = 0
  for (let i = 0; i < total; i++) {
    m += mass[i]
    px += mass[i] * vx[i]
    py += mass[i] * vy[i]
  }
  for (let i = 0; i < total; i++) {
    vx[i] -= px / m
    vy[i] -= py / m
  }
  return { tx, ty, vx, vy, kind, mass }
}

export function baryonBudget(): number {
  return (COSMOS.dmCount * COSMOS.dmMass) / COSMOS.darkPerBaryon
}

export const cosmosBangFeature: Feature = createBangFeature(
  (region, count) => {
    feedState(region).pool = Math.max(0, baryonBudget() - count * COSMIC.gasMass)
    return planPeriodicCosmos(region.rng, count, region.config.G ?? GAME_SIM.G)
  },
  { inflationDuration: 0, defaultCount: () => COSMOS.gasCount },
)

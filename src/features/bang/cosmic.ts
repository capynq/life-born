import { COSMIC, WORLD } from '../../config'
import { scaledCosmic } from '../world'
import { Kind } from '../../sim/bodies'
import type { Rng } from '../../sim/rng'
import { createBangFeature } from './index'
import type { BangPlan } from './plan'

export interface CosmicParams {
  radius: number
  dmCount: number
  dmMass: number
  gasMass: number
  modes: number
  minWavelength: number
  maxWavelength: number
  spectralIndex: number
  displacementRms: number
  growthRate: number
  hubbleFraction: number
  spinFraction: number
  inflationDuration: number
}

export type DisplacementField = (qx: number, qy: number) => [number, number]

export interface Lagrangian {
  x: Float64Array
  y: Float64Array
}

const GLASS_JITTER = 0.15
const TWO_PI = 2 * Math.PI

function sampleDisc(rng: Rng, count: number, radius: number): Lagrangian {
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  const radiusSq = radius * radius
  for (let i = 0; i < count; i++) {
    let px = 0
    let py = 0
    do {
      px = rng.range(-radius, radius)
      py = rng.range(-radius, radius)
    } while (px * px + py * py > radiusSq)
    x[i] = px
    y[i] = py
  }
  return { x, y }
}

export function lagrangianPoints(rng: Rng, count: number, radius: number): Lagrangian {
  const points = sampleDisc(rng, count, radius)
  const spacing = Math.sqrt((Math.PI * radius * radius) / Math.max(1, count))
  for (let i = 0; i < count; i++) {
    points.x[i] += rng.gaussian() * GLASS_JITTER * spacing
    points.y[i] += rng.gaussian() * GLASS_JITTER * spacing
  }
  return points
}

interface Modes {
  ux: Float64Array
  uy: Float64Array
  wavenumber: Float64Array
  phase: Float64Array
  amplitude: Float64Array
}

function drawModes(rng: Rng, params: CosmicParams): Modes {
  const m = params.modes
  const modes: Modes = {
    ux: new Float64Array(m),
    uy: new Float64Array(m),
    wavenumber: new Float64Array(m),
    phase: new Float64Array(m),
    amplitude: new Float64Array(m),
  }
  const logRatio = Math.log(params.maxWavelength / params.minWavelength)
  for (let k = 0; k < m; k++) {
    const wavelength = params.minWavelength * Math.exp(logRatio * rng.next())
    const theta = TWO_PI * rng.next()
    modes.ux[k] = Math.cos(theta)
    modes.uy[k] = Math.sin(theta)
    modes.wavenumber[k] = TWO_PI / wavelength
    modes.phase[k] = TWO_PI * rng.next()
    modes.amplitude[k] = Math.pow(wavelength, params.spectralIndex)
  }
  return modes
}

function evaluate(modes: Modes, qx: number, qy: number): [number, number] {
  let dx = 0
  let dy = 0
  for (let k = 0; k < modes.amplitude.length; k++) {
    const along = modes.ux[k] * qx + modes.uy[k] * qy
    const s = modes.amplitude[k] * Math.sin(modes.wavenumber[k] * along + modes.phase[k])
    dx += s * modes.ux[k]
    dy += s * modes.uy[k]
  }
  return [dx, dy]
}

function normaliseTo(modes: Modes, qx: ArrayLike<number>, qy: ArrayLike<number>, target: number): void {
  const n = qx.length
  let sumSq = 0
  for (let i = 0; i < n; i++) {
    const [dx, dy] = evaluate(modes, qx[i], qy[i])
    sumSq += dx * dx + dy * dy
  }
  const rms = n > 0 ? Math.sqrt(sumSq / n) : 0
  const scale = rms > 0 ? target / rms : 0
  for (let k = 0; k < modes.amplitude.length; k++) {
    modes.amplitude[k] *= scale
  }
}

function drawVoidModes(rng: Rng, params: CosmicParams): Modes {
  const m = WORLD.voidModes
  const modes: Modes = {
    ux: new Float64Array(m),
    uy: new Float64Array(m),
    wavenumber: new Float64Array(m),
    phase: new Float64Array(m),
    amplitude: new Float64Array(m),
  }
  for (let k = 0; k < m; k++) {
    const wavelength = params.radius * (WORLD.voidMin + (WORLD.voidMax - WORLD.voidMin) * rng.next())
    const theta = TWO_PI * rng.next()
    modes.ux[k] = Math.cos(theta)
    modes.uy[k] = Math.sin(theta)
    modes.wavenumber[k] = TWO_PI / wavelength
    modes.phase[k] = TWO_PI * rng.next()
    modes.amplitude[k] = 1
  }
  return modes
}

function concatModes(a: Modes, b: Modes): Modes {
  const cat = (x: Float64Array, y: Float64Array): Float64Array => Float64Array.from([...x, ...y])
  return {
    ux: cat(a.ux, b.ux),
    uy: cat(a.uy, b.uy),
    wavenumber: cat(a.wavenumber, b.wavenumber),
    phase: cat(a.phase, b.phase),
    amplitude: cat(a.amplitude, b.amplitude),
  }
}

export function displacementField(
  rng: Rng,
  params: CosmicParams,
  qx: ArrayLike<number>,
  qy: ArrayLike<number>,
): DisplacementField {
  const base = drawModes(rng, params)
  normaliseTo(base, qx, qy, params.displacementRms * params.radius)
  if (WORLD.voidContrast <= 0) {
    return (x: number, y: number) => evaluate(base, x, y)
  }
  const voids = drawVoidModes(rng, params)
  normaliseTo(voids, qx, qy, WORLD.voidContrast * params.radius)
  const modes = concatModes(base, voids)
  return (x: number, y: number) => evaluate(modes, x, y)
}

export function planCosmicWeb(
  rng: Rng,
  gasCount: number,
  G: number,
  params: CosmicParams = scaledCosmic(),
): BangPlan {
  const { dmCount, radius } = params
  const dm = lagrangianPoints(rng, dmCount, radius)
  const gas = lagrangianPoints(rng, gasCount, radius)
  const psi = displacementField(rng, params, dm.x, dm.y)

  const total = dmCount + gasCount
  const totalMass = dmCount * params.dmMass + gasCount * params.gasMass
  const escape = Math.sqrt((2 * G * totalMass) / radius)
  const hubble = (params.hubbleFraction * escape) / radius
  const spin = (params.spinFraction * escape) / radius

  const tx = new Float64Array(total)
  const ty = new Float64Array(total)
  const vx = new Float64Array(total)
  const vy = new Float64Array(total)
  const kind = new Uint8Array(total)
  const mass = new Float64Array(total)

  const place = (i: number, qx: number, qy: number, bodyKind: number, bodyMass: number): void => {
    const [dx, dy] = psi(qx, qy)
    const x = qx + dx
    const y = qy + dy
    tx[i] = x
    ty[i] = y
    vx[i] = hubble * x + params.growthRate * dx - spin * y
    vy[i] = hubble * y + params.growthRate * dy + spin * x
    kind[i] = bodyKind
    mass[i] = bodyMass
  }

  for (let i = 0; i < dmCount; i++) {
    place(i, dm.x[i], dm.y[i], Kind.DarkMatter, params.dmMass)
  }
  for (let i = 0; i < gasCount; i++) {
    place(dmCount + i, gas.x[i], gas.y[i], Kind.Dust, params.gasMass)
  }

  let totalM = 0
  let cx = 0
  let cy = 0
  let mvx = 0
  let mvy = 0
  for (let i = 0; i < total; i++) {
    totalM += mass[i]
    cx += mass[i] * tx[i]
    cy += mass[i] * ty[i]
    mvx += mass[i] * vx[i]
    mvy += mass[i] * vy[i]
  }
  cx /= totalM
  cy /= totalM
  mvx /= totalM
  mvy /= totalM
  for (let i = 0; i < total; i++) {
    tx[i] -= cx
    ty[i] -= cy
    vx[i] -= mvx
    vy[i] -= mvy
  }

  return { tx, ty, vx, vy, kind, mass }
}

export const cosmicBangFeature = createBangFeature(
  (region, count) => planCosmicWeb(region.rng, count, region.config.G),
  { inflationDuration: COSMIC.inflationDuration, id: 'bang', defaultCount: () => scaledCosmic().gasCount },
)

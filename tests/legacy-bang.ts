import { WORLD } from '../src/config'
import { defineFeature, type Feature } from '../src/engine/feature'
import type { Region } from '../src/engine/region'
import type { ForceField } from '../src/engine/systems'
import { createBangFeature, type BangPlan } from '../src/features/bang'
import { Kind } from '../src/sim/bodies'
import type { Rng } from '../src/sim/rng'

export const BANG = {
  initialDust: 400,
  inflationDuration: 1.2,
  discRadius: 320,
  clumpCountMin: 4,
  clumpCountMax: 7,
  clumpFraction: 0.6,
  clumpRadiusMin: 18,
  clumpRadiusMax: 45,
  rotationFraction: 0.75,
  radialFraction: 0.08,
  noiseFraction: 0.12,
  clumpDispersion: 0.3,
} as const

export const HALO = { velocity: 4, coreRadius: 220 } as const

export type BangConfig = { [K in keyof typeof BANG]: number }

export function scaledBang(): BangConfig {
  return {
    ...BANG,
    initialDust: Math.round(BANG.initialDust * WORLD.scale * WORLD.scale),
    discRadius: BANG.discRadius * WORLD.scale,
  }
}

export interface HaloParams {
  velocity: number
  coreRadius: number
}

interface Clump {
  x: number
  y: number
  radius: number
  members: number
}

const DISC_SOFTENING_SQ = 25
const EPSILON = 1e-6

function circularSpeed(r: number, enclosed: number, G: number, halo?: HaloParams): number {
  const r2 = r * r
  const disc = (G * enclosed * r2) / Math.pow(r2 + DISC_SOFTENING_SQ, 1.5)
  const haloTerm = halo ? (halo.velocity * halo.velocity * r2) / (r2 + halo.coreRadius * halo.coreRadius) : 0
  return Math.sqrt(disc + haloTerm)
}

function countAtOrBelow(sorted: Float64Array, value: number): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (sorted[mid] <= value) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

export function planBigBang(
  rng: Rng,
  count: number,
  G: number,
  halo?: HaloParams,
  params: BangConfig = scaledBang(),
): BangPlan {
  const tx = new Float64Array(count)
  const ty = new Float64Array(count)
  const vx = new Float64Array(count)
  const vy = new Float64Array(count)
  const kind = new Uint8Array(count).fill(Kind.Dust)
  const mass = new Float64Array(count).fill(1)
  if (count === 0) {
    return { tx, ty, vx, vy, kind, mass }
  }

  const clumpTotal = rng.int(params.clumpCountMin, params.clumpCountMax + 1)
  const clumps: Clump[] = []
  for (let c = 0; c < clumpTotal; c++) {
    const centreRadius = params.discRadius * 0.85 * Math.sqrt(rng.next())
    const angle = 2 * Math.PI * rng.next()
    clumps.push({
      x: centreRadius * Math.cos(angle),
      y: centreRadius * Math.sin(angle),
      radius: rng.range(params.clumpRadiusMin, params.clumpRadiusMax),
      members: 0,
    })
  }

  const clumpOf = new Int32Array(count)
  for (let i = 0; i < count; i++) {
    if (rng.next() < params.clumpFraction) {
      const c = rng.int(0, clumpTotal)
      const clump = clumps[c]
      clump.members++
      clumpOf[i] = c
      tx[i] = clump.x + rng.gaussian() * clump.radius * 0.5
      ty[i] = clump.y + rng.gaussian() * clump.radius * 0.5
    } else {
      clumpOf[i] = -1
      const radius = params.discRadius * Math.sqrt(rng.next())
      const angle = 2 * Math.PI * rng.next()
      tx[i] = radius * Math.cos(angle)
      ty[i] = radius * Math.sin(angle)
    }
  }

  let meanX = 0
  let meanY = 0
  for (let i = 0; i < count; i++) {
    meanX += tx[i]
    meanY += ty[i]
  }
  meanX /= count
  meanY /= count
  for (let i = 0; i < count; i++) {
    tx[i] -= meanX
    ty[i] -= meanY
  }
  for (const clump of clumps) {
    clump.x -= meanX
    clump.y -= meanY
  }

  const radii = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    radii[i] = Math.hypot(tx[i], ty[i])
  }
  const sortedRadii = Float64Array.from(radii).sort()

  const clumpBulkX = new Float64Array(clumpTotal)
  const clumpBulkY = new Float64Array(clumpTotal)
  const clumpSigma = new Float64Array(clumpTotal)
  for (let c = 0; c < clumpTotal; c++) {
    const clump = clumps[c]
    const centreRadius = Math.hypot(clump.x, clump.y)
    const enclosed = countAtOrBelow(sortedRadii, centreRadius)
    const speed = circularSpeed(centreRadius, enclosed, G, halo) * params.rotationFraction
    const inv = centreRadius > EPSILON ? 1 / centreRadius : 0
    clumpBulkX[c] = -clump.y * inv * speed
    clumpBulkY[c] = clump.x * inv * speed
    clumpSigma[c] = params.clumpDispersion * Math.sqrt((G * clump.members) / clump.radius)
  }

  for (let i = 0; i < count; i++) {
    const c = clumpOf[i]
    if (c >= 0) {
      vx[i] = clumpBulkX[c] + rng.gaussian() * clumpSigma[c]
      vy[i] = clumpBulkY[c] + rng.gaussian() * clumpSigma[c]
      continue
    }
    const r = radii[i]
    const vc = circularSpeed(r, countAtOrBelow(sortedRadii, r), G, halo)
    const inv = r > EPSILON ? 1 / r : 0
    const ux = tx[i] * inv
    const uy = ty[i] * inv
    const noise = vc * params.noiseFraction
    vx[i] = -uy * vc * params.rotationFraction + ux * vc * params.radialFraction + rng.gaussian() * noise
    vy[i] = ux * vc * params.rotationFraction + uy * vc * params.radialFraction + rng.gaussian() * noise
  }

  let meanVx = 0
  let meanVy = 0
  for (let i = 0; i < count; i++) {
    meanVx += vx[i]
    meanVy += vy[i]
  }
  meanVx /= count
  meanVy /= count
  for (let i = 0; i < count; i++) {
    vx[i] -= meanVx
    vy[i] -= meanVy
  }

  return { tx, ty, vx, vy, kind, mass }
}

export function haloFeature(params: HaloParams = HALO): Feature {
  const read = (region: Region): HaloParams =>
    region.state<HaloParams>('halo', () => ({ velocity: params.velocity, coreRadius: params.coreRadius }))

  const force: ForceField = {
    id: 'halo',
    apply(region: Region): void {
      const { velocity, coreRadius } = read(region)
      const { bodies } = region
      const n = bodies.count
      const x = bodies.x
      const y = bodies.y
      const ax = bodies.ax
      const ay = bodies.ay
      const v2 = velocity * velocity
      const rc2 = coreRadius * coreRadius
      for (let i = 0; i < n; i++) {
        const f = -v2 / (x[i] * x[i] + y[i] * y[i] + rc2)
        ax[i] += f * x[i]
        ay[i] += f * y[i]
      }
    },
    potential(region: Region): number {
      const { velocity, coreRadius } = read(region)
      const { bodies } = region
      const rc2 = coreRadius * coreRadius
      const halfV2 = 0.5 * velocity * velocity
      let u = 0
      for (let i = 0; i < bodies.count; i++) {
        u += bodies.mass[i] * halfV2 * Math.log(bodies.x[i] * bodies.x[i] + bodies.y[i] * bodies.y[i] + rc2)
      }
      return u
    },
  }

  return defineFeature({
    id: 'halo',
    forces: [force],
    init(region: Region): void {
      read(region)
    },
  })
}

function haloParams(region: Region): HaloParams | undefined {
  return region.installed.includes('halo') ? (region.featureState.halo as HaloParams) : undefined
}

export const bangFeature: Feature = createBangFeature((region, count) => planBigBang(region.rng, count, region.config.G, haloParams(region)), {
  inflationDuration: BANG.inflationDuration,
  defaultCount: () => scaledBang().initialDust,
})

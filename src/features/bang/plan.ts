import { scaledBang, type BangConfig } from '../world'
import { Kind } from '../../sim/bodies'
import type { Rng } from '../../sim/rng'

export interface BangPlan {
  tx: Float64Array
  ty: Float64Array
  vx: Float64Array
  vy: Float64Array
  kind: Uint8Array
  mass: Float64Array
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

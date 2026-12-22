import { hash32 } from '../../sim/rng'
import { FEATURE, ramp01, TAU, texelRad, unit, type GroundGrid } from './groundGrid'

/* Craters stamped into a world's ground: a bowl with a sharp raised rim, flat floored when large, with a peak when largest, and bright rays when young. */
export interface CraterMark {
  lat: number
  lon: number
  rad: number
  seed: number
  young: boolean
}

export interface CraterStyle {
  floorAt: number
  floor: number
  depth: number
}

const RIM = 0.45
const BOWL = 0.42
const FLAT_FROM = 0.07
const PEAK_FROM = 0.1
const APRON = 1.7
const RAY_REACH = 5
const MIN_TEXELS = 1.4

function floorOf(x: number, flat: boolean): number {
  if (!flat) {
    return -1 + (1 + RIM) * x * x
  }
  return x < 0.62 ? -1 : -1 + ramp01(0.62, 1, x) * (1 + RIM)
}

interface Ray {
  angle: number
  reach: number
}

function raysOf(seed: number, phase: number): Ray[] {
  const count = 8 + (seed % 6)
  return Array.from({ length: count }, (_, q) => ({ angle: phase + (q / count) * TAU + 0.9 * (unit(seed, q) - 0.5), reach: 1.7 + 3.2 * unit(seed ^ 77, q) ** 2 }))
}

function onRay(rays: readonly Ray[], x: number, theta: number, h: number): boolean {
  if (h < 1.5 - x * 0.75) {
    return true
  }
  for (const { angle, reach } of rays) {
    if (x >= reach) {
      continue
    }
    const da = Math.abs(theta - angle - TAU * Math.round((theta - angle) / TAU))
    if (da * x < 0.2 * (1.2 - x / reach) && h < 1 - 0.62 * (x / reach)) {
      return true
    }
  }
  return false
}

export function* stampCrater(g: GroundGrid, mark: CraterMark, style: CraterStyle): Generator<void> {
  const { width: W, height: H, h, feature } = g
  const { lat, lon, rad, seed, young } = mark
  if (rad < MIN_TEXELS * texelRad(W)) {
    return
  }
  const reach = rad * (young ? RAY_REACH : APRON)
  const y0 = Math.max(0, Math.floor(((Math.PI / 2 - lat - reach) / Math.PI) * H))
  const y1 = Math.min(H - 1, Math.ceil(((Math.PI / 2 - lat + reach) / Math.PI) * H))
  const sl = Math.sin(lat)
  const cl = Math.cos(lat)
  const phase = (seed % 628) / 100
  const p1c = Math.cos(phase)
  const p1s = Math.sin(phase)
  const p2c = Math.cos(2 * phase)
  const p2s = Math.sin(2 * phase)
  const rays = young ? raysOf(seed, phase) : []
  const c0 = Math.round(((lon + Math.PI) / TAU) * W)
  const flat = rad > FLAT_FROM
  const floored = rad > style.floorAt
  const deep = rad * BOWL * style.depth
  for (let y = y0; y <= y1; y++) {
    const la = Math.PI / 2 - ((y + 0.5) / H) * Math.PI
    const sa = Math.sin(la)
    const ca = Math.cos(la)
    const half = Math.min(W / 2, Math.ceil((reach / Math.max(0.03, ca) / TAU) * W) + 1)
    for (let k = -half; k < half; k++) {
      const X = (((c0 + k) % W) + W) % W
      const dl = -Math.PI + ((X + 0.5) / W) * TAU - lon
      const cd = Math.cos(dl)
      const chord2 = Math.max(0, 2 - 2 * (sl * sa + cl * ca * cd))
      const d = Math.sqrt(chord2) * (1 + chord2 / 24)
      if (d > reach * 1.12) {
        continue
      }
      const e0 = ca * Math.sin(dl)
      const n0 = sa * cl - ca * sl * cd
      const inv = 1 / Math.max(1e-9, Math.sqrt(e0 * e0 + n0 * n0))
      const e = e0 * inv
      const n = n0 * inv
      const e2 = e * e - n * n
      const n2 = 2 * e * n
      const e3 = e2 * e - n2 * n
      const n3 = e2 * n + n2 * e
      const e4 = e2 * e2 - n2 * n2
      const n4 = 2 * e2 * n2
      const e7 = e4 * e3 - n4 * n3
      const n7 = e4 * n3 + n4 * e3
      const x = (d / rad) * (1 + 0.06 * (n3 * p1c + e3 * p1s) + 0.04 * (n7 * p2c + e7 * p2s))
      const i = y * W + X
      if (x < 1) {
        h[i] = h[i] * (0.25 + 0.75 * ramp01(0.5, 1, x)) + floorOf(x, flat) * deep
        if (rad > PEAK_FROM && x < 0.2) {
          h[i] += (0.2 - x) * rad * 2.2
        }
        if (floored && x < 0.72) {
          feature[i] = style.floor
        }
      } else if (x < APRON) {
        const t = 1 - (x - 1) / (APRON - 1)
        h[i] += RIM * deep * t * t
      }
      if (young && x > 0.95 && x < RAY_REACH && onRay(rays, x, Math.atan2(n, e), hash32(i, seed) / 4294967296)) {
        feature[i] = FEATURE.ray
      }
    }
    yield
  }
}

import { ValueNoise3 } from '../../surface/noise'
import { FEATURE, ramp01, TAU, texelRad, unit, type GroundGrid } from './groundGrid'

/* The cracks of an ice shell (LB-134): a few long ones that bend gently, fade at their ends and are lost under the ice in places, with short branches leaving them, and a few faint lines of their own. The paths are laid once from the seed; every level stamps the same ones. */
export interface Crack {
  /* Per point: the direction (x, y, z), half the width in radii, and the strength, 0 to 1. */
  points: Float32Array
  /* A main crack is a dark line between two raised banks; the others only stain the ice. */
  main: boolean
}

const POINT = 5
const STEP = 0.05
const STAMP_STEP = 0.45
const BANK_REACH = 1.9
const CORE = 0.75
const MAIN_WIDTH = 0.0165
const THIN_WIDTH = 0.0075
/* The strength at which a main crack turns from a stain to an open line, at which any crack stains the ice rather than only greying it, and at which it shows at all. */
const OPEN_FROM = 0.5
const STAIN_FROM = 0.34
const SHOWN_FROM = 0.16
/* The narrowest line a level can draw, in texels, and how much of its strength a crack narrower than that keeps. */
const MIN_TEXELS = 0.72
const THIN_KEEPS = 0.45

/* How cracked a shell is, 0 (nearly clean) to 1. */
export function crackiness(seed: number): number {
  return unit(seed, 0x81) ** 0.7
}

interface Walk {
  p: [number, number, number]
  d: [number, number, number]
}

function turned(w: Walk, angle: number): Walk {
  const [px, py, pz] = w.p
  const [dx, dy, dz] = w.d
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return { p: [px, py, pz], d: [dx * c + (py * dz - pz * dy) * s, dy * c + (pz * dx - px * dz) * s, dz * c + (px * dy - py * dx) * s] }
}

function stepped(w: Walk, by: number): Walk {
  const c = Math.cos(by)
  const s = Math.sin(by)
  const { p, d } = w
  return { p: [p[0] * c + d[0] * s, p[1] * c + d[1] * s, p[2] * c + d[2] * s], d: [d[0] * c - p[0] * s, d[1] * c - p[1] * s, d[2] * c - p[2] * s] }
}

function anywhere(seed: number, k: number): Walk {
  const y = 2 * unit(seed ^ 0x82, k) - 1
  const lon = unit(seed ^ 0x83, k) * TAU
  const c = Math.sqrt(1 - y * y)
  const w: Walk = { p: [c * Math.cos(lon), y, c * Math.sin(lon)], d: [-Math.sin(lon), 0, Math.cos(lon)] }
  return turned(w, unit(seed ^ 0x84, k) * TAU)
}

class CrackMaker {
  readonly cracks: Crack[] = []
  private readonly noise: ValueNoise3
  private lane = 0

  constructor(private readonly seed: number) {
    this.noise = new ValueNoise3(seed ^ 0x88)
  }

  /* Walks one crack from `from`, and says where it was at each point. A branch starts at full strength and only fades. */
  lay(from: Walk, length: number, width: number, strength: number, main: boolean, branch: boolean): Walk[] {
    const lane = (this.lane += 1) * 3.7
    const count = Math.max(4, Math.ceil(length / STEP))
    const points = new Float32Array(count * POINT)
    const bend = 0.9 * (this.noise.sample(lane, 0.5, 40.5))
    const trail: Walk[] = []
    let w = from
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const at = i * STEP
      const ends = (branch ? 1 : ramp01(0, 0.22, t)) * ramp01(1, branch ? 0.2 : 0.75, t)
      const vary = this.noise.fbm(lane, at * 2.6, 9.5, 2)
      const broken = ramp01(-0.5, 0.05, this.noise.sample(lane, at * 2.8, 21.5))
      const s = Math.min(1, strength * ends * (0.92 + 0.9 * vary)) * broken
      points.set([...w.p, width * (0.25 + 0.75 * ends * broken) * (1 + 0.7 * vary), Math.max(0, s)], i * POINT)
      trail.push(w)
      w = stepped(turned(w, STEP * (bend + 3.2 * this.noise.fbm(lane, at * 2.4, 33.5, 2))), STEP)
    }
    this.cracks.push({ points, main })
    return trail
  }

  main(k: number): void {
    const { seed } = this
    const trail = this.lay(anywhere(seed, k), 1.5 + 2 * unit(seed ^ 0x85, k), MAIN_WIDTH * (0.8 + 0.4 * unit(seed ^ 0x86, k)), 1.1, true, false)
    const branches = 2 + Math.floor(3 * unit(seed ^ 0x8a, k))
    for (let b = 0; b < branches; b++) {
      const n = k * 8 + b
      const from = trail[Math.floor(trail.length * (0.18 + (0.64 * (b + unit(seed ^ 0x8b, n))) / branches))]
      const side = unit(seed ^ 0x8c, n) < 0.5 ? -1 : 1
      const angle = side * (0.45 + 0.6 * unit(seed ^ 0x8d, n))
      this.lay(turned(from, angle), 0.25 + 0.5 * unit(seed ^ 0x8e, n), THIN_WIDTH * 1.25, 0.85, false, true)
    }
  }

  faint(k: number): void {
    const { seed } = this
    this.lay(anywhere(seed ^ 0x9b, k), 0.5 + 0.9 * unit(seed ^ 0x8f, k), THIN_WIDTH, 0.6, false, false)
  }
}

export function cracksOf(seed: number): Crack[] {
  const much = crackiness(seed)
  const maker = new CrackMaker(seed)
  const mains = 1 + Math.round(8 * much)
  for (let k = 0; k < mains; k++) {
    maker.main(k)
  }
  const faints = 2 + Math.round(8 * much)
  for (let k = 0; k < faints; k++) {
    maker.faint(k)
  }
  return maker.cracks
}

export function* stampCracks(g: GroundGrid, cracks: readonly Crack[]): Generator<void> {
  const least = MIN_TEXELS * texelRad(g.width)
  for (const { points, main } of cracks) {
    let done = 0
    for (let o = 0; o + POINT < points.length; o += POINT) {
      const wide = points[o + 3]
      const stamps = Math.max(1, Math.ceil(STEP / (STAMP_STEP * Math.max(wide, least))))
      for (let k = 0; k < stamps; k++) {
        const t = k / stamps
        const mix = (c: number): number => points[o + c] + (points[o + POINT + c] - points[o + c]) * t
        const w = mix(3)
        const s = mix(4) * Math.min(1, THIN_KEEPS + ((1 - THIN_KEEPS) * w) / least)
        if (s > SHOWN_FROM) {
          stampAt(g, mix(0), mix(1), mix(2), Math.max(w, least), s, main)
        }
        done++
        if (done % 32 === 0) {
          yield
        }
      }
    }
    yield
  }
}

function stampAt(g: GroundGrid, x: number, y: number, z: number, wide: number, strength: number, main: boolean): void {
  const { width: W, height: H, h, feature } = g
  const flat = Math.hypot(x, z)
  const lat = Math.atan2(y, flat)
  const cl = Math.max(0.03, flat)
  const mid = ((Math.atan2(z, x) + Math.PI) / TAU) * W
  const open = main && strength > OPEN_FROM
  const far = open ? BANK_REACH : CORE
  const bank = ramp01(OPEN_FROM, 0.85, strength)
  const reach = wide * far
  const y0 = Math.max(0, Math.floor(((Math.PI / 2 - lat - reach) / Math.PI) * H))
  const y1 = Math.min(H - 1, Math.ceil(((Math.PI / 2 - lat + reach) / Math.PI) * H))
  const c0 = Math.floor(mid)
  const half = Math.min(W / 2, Math.ceil((reach / cl / TAU) * W) + 1)
  for (let r = y0; r <= y1; r++) {
    const dy = (Math.PI / 2 - ((r + 0.5) / H) * Math.PI - lat) / wide
    for (let k = -half; k <= half; k++) {
      const dx = (((c0 + k + 0.5 - mid) / W) * TAU * cl) / wide
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= far) {
        continue
      }
      const i = r * W + ((((c0 + k) % W) + W) % W)
      if (d < CORE) {
        if (open) {
          feature[i] = FEATURE.linea
          h[i] = -0.012
        } else if (feature[i] !== FEATURE.linea && feature[i] !== FEATURE.stain) {
          feature[i] = strength > STAIN_FROM ? FEATURE.stain : FEATURE.seam
        }
      } else if (feature[i] !== FEATURE.linea) {
        h[i] = Math.max(h[i], bank * (0.05 + wide * 0.9 * (BANK_REACH - d)))
      }
    }
  }
}

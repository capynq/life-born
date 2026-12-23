import { Kind } from '../sim/bodies'
import { BAYER4, bayer, rampIndex } from './dither'
import { systemViewAlpha, type Camera } from './camera'
import { ART_SCALE, HALOS } from '../config'
import { CLOUD_FACTOR, CLOUD_SHIFT, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { isRockyDust } from '../features/rockyDust'
import { rampCircle } from './raster'
import type { BodyView } from './view'

const LARGE_DUST_PX = 1.5
const LARGE_DUST_MAX_RADIUS = 3
const SYSTEM_THIN_MAX = 0.7
const DENSITY_CAP = 65535
const EMIT_MIN_DENSITY = 3
const EMIT_STRENGTH = 0.06
const EMIT_MAX_DENSITY = 12
const LOG_RANGE = 4
const HALO_ROW = 8
const HALO_PEAK = 9
const HALO_MAX_PX = 64
const HALO_MIN_PX = 1
const HALO_STAMP_LIMIT = 32
const NFW_CUSP_FLOOR = 1e-3
const NFW_PROFILE_CAP = 4
const NFW_EDGE = 1 / 3
const HALO_REACH = 0.5
const HALO_BUCKET = 1.06
const PROFILE_SAMPLES = 512
const CLOUD_GAS_CELL = 26
const CLOUD_ABSORB_CELL = 0.5
const CLOUD_PIXEL_SHARE = 1 / (CLOUD_FACTOR * CLOUD_FACTOR)
const GAS_TINT: readonly [number, number, number] = [0.62, 0.6, 0.98]
const GRAIN_MIN_SIGMA = 1.5
const GRAIN_SIGMA_PER_PX = 2.5
const GRAIN_GLOW_AMOUNT = 0.1
const GRAIN_ABSORB_AMOUNT = 0.1

interface DensityStyle {
  kind: number
  ramp: readonly number[]
  floor: number
  span: number
  largeTone: number
  emissive: boolean
  accepts?: (id: number) => boolean
  cloud?: 'glow' | 'absorb'
}

export class DensityLayer {
  private width = 0
  private height = 0
  protected density: Uint16Array = new Uint16Array(0)
  private touched: Uint32Array = new Uint32Array(0)
  private touchedCount = 0

  constructor(private readonly style: DensityStyle) {}

  protected deposit(idx: number, amount: number): void {
    const d = this.density[idx]
    if (d === 0) {
      this.touched[this.touchedCount++] = idx
    }
    const next = d + amount
    this.density[idx] = next > DENSITY_CAP ? DENSITY_CAP : next
  }

  protected beforeFlush(_fb: Framebuffer, _cam: Camera, _halos: ArrayLike<number> | undefined): void {}

  draw(fb: Framebuffer, bodies: BodyView, cam: Camera, halos?: ArrayLike<number>, cloud: CloudLayer | null = null): void {
    this.ensure(fb.width, fb.height)
    const { kind, ramp, largeTone, emissive, floor, span, accepts } = this.style
    const w = fb.width
    const h = fb.height
    const keep = 1 - SYSTEM_THIN_MAX * systemViewAlpha(cam.zoom * ART_SCALE)
    const soft = cloud !== null && this.style.cloud !== undefined
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== kind || (accepts !== undefined && !accepts(bodies.id?.[i] ?? 0))) {
        continue
      }
      const fx = cam.worldToScreenX(bodies.x[i])
      const fy = cam.worldToScreenY(bodies.y[i])
      const sx = Math.round(fx)
      const sy = Math.round(fy)
      const size = cam.zoom * bodies.radius[i]
      if (size >= LARGE_DUST_PX) {
        const radius = Math.min(LARGE_DUST_MAX_RADIUS, size * 0.5)
        if (soft && cloud !== null) {
          this.softGrain(cloud, fx / CLOUD_FACTOR, fy / CLOUD_FACTOR, radius, keep)
        } else if (keep >= 1) {
          rampCircle(fb, sx, sy, radius, ramp, largeTone)
        } else {
          rampDiscKept(fb, sx, sy, radius, ramp, largeTone, keep)
        }
        continue
      }
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
        continue
      }
      if (!soft && keep < 1 && keep <= bayer(sx, sy)) {
        continue
      }
      const idx = sy * w + sx
      const d = this.density[idx]
      if (d === 0) {
        this.touched[this.touchedCount++] = idx
      }
      if (d < DENSITY_CAP) {
        this.density[idx] = d + 1
      }
    }

    this.beforeFlush(fb, cam, halos)
    if (soft && cloud !== null) {
      this.flushSoft(cloud, w, keep)
      return
    }
    for (let k = 0; k < this.touchedCount; k++) {
      const idx = this.touched[k]
      const d = this.density[idx]
      this.density[idx] = 0
      const x = idx % w
      const y = (idx - x) / w
      const t = Math.min(1, Math.log2(1 + d) / LOG_RANGE)
      const color = rampIndex(ramp, floor + span * t, x, y)
      fb.set(x, y, color)
      if (emissive && d >= EMIT_MIN_DENSITY) {
        fb.emit(x, y, color, EMIT_STRENGTH * Math.min(d, EMIT_MAX_DENSITY))
      }
    }
    this.touchedCount = 0
  }

  private softGrain(cloud: CloudLayer, cx: number, cy: number, radius: number, keep: number): void {
    const sigma = Math.max(GRAIN_MIN_SIGMA, radius * GRAIN_SIGMA_PER_PX)
    if (this.style.cloud === 'glow') {
      cloud.depositBlob(cx, cy, sigma, GAS_TINT[0], GAS_TINT[1], GAS_TINT[2], GRAIN_GLOW_AMOUNT * keep)
    } else {
      cloud.depositAbsorbBlob(cx, cy, sigma, GRAIN_ABSORB_AMOUNT * keep)
    }
  }

  private flushSoft(cloud: CloudLayer, w: number, keep: number): void {
    const glow = this.style.cloud === 'glow'
    const gain = (glow ? CLOUD_GAS_CELL : CLOUD_ABSORB_CELL) * CLOUD_PIXEL_SHARE * keep
    for (let k = 0; k < this.touchedCount; k++) {
      const idx = this.touched[k]
      const d = this.density[idx]
      this.density[idx] = 0
      const x = idx % w
      const y = (idx - x) / w
      const amount = Math.min(1, Math.log2(1 + d) / LOG_RANGE) * gain
      if (glow) {
        cloud.depositGlow(x >> CLOUD_SHIFT, y >> CLOUD_SHIFT, GAS_TINT[0], GAS_TINT[1], GAS_TINT[2], amount)
      } else {
        cloud.depositAbsorb(x >> CLOUD_SHIFT, y >> CLOUD_SHIFT, amount)
      }
    }
    this.touchedCount = 0
  }

  private ensure(width: number, height: number): void {
    if (width === this.width && height === this.height) {
      return
    }
    this.width = width
    this.height = height
    this.density = new Uint16Array(width * height)
    this.touched = new Uint32Array(width * height)
    this.touchedCount = 0
  }
}

function rampDiscKept(
  fb: Framebuffer,
  cx: number,
  cy: number,
  r: number,
  ramp: readonly number[],
  t: number,
  keep: number,
): void {
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const reach = Math.ceil(r)
  const rr = r * r
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - ccy
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      if (dx * dx + dy * dy > rr || keep <= bayer(px, py)) {
        continue
      }
      fb.pixels[py * fb.width + px] = rampIndex(ramp, t, px, py)
    }
  }
}

export class DustLayer extends DensityLayer {
  constructor(rocky = false) {
    super({
      kind: Kind.Dust,
      ramp: rocky ? RAMP.rockyDust : RAMP.dust,
      floor: 0.15,
      span: 0.85,
      largeTone: 0.75,
      emissive: !rocky,
      accepts: (id) => isRockyDust(id) === rocky,
      cloud: rocky ? 'absorb' : 'glow',
    })
  }
}

interface HaloStamp {
  dx: Int16Array
  v: Float32Array
  rowDy: Int16Array
  rowStart: Int32Array
  rowEnd: Int32Array
}

export class DarkMatterLayer extends DensityLayer {
  private readonly stamps = new Map<number, HaloStamp>()

  constructor() {
    super({ kind: Kind.DarkMatter, ramp: RAMP.magenta, floor: 0.1, span: 0.9, largeTone: 0.4, emissive: false })
  }

  protected override beforeFlush(fb: Framebuffer, cam: Camera, halos: ArrayLike<number> | undefined): void {
    if (halos === undefined || halos.length < HALO_ROW) {
      return
    }
    const keep = 1 - SYSTEM_THIN_MAX * systemViewAlpha(cam.zoom * ART_SCALE)
    if (keep <= 0) {
      return
    }
    for (let k = 0; k + HALO_ROW <= halos.length; k += HALO_ROW) {
      const radius = Math.min(HALO_MAX_PX, Math.round(cam.zoom * halos[k + 5]))
      if (radius < HALO_MIN_PX) {
        continue
      }
      this.splatHalo(fb, cam.worldToScreenX(halos[k + 2]), cam.worldToScreenY(halos[k + 3]), radius, keep)
    }
  }

  private splatHalo(fb: Framebuffer, cx: number, cy: number, radius: number, keep: number): void {
    const stamp = this.stampFor(bucketRadius(radius))
    const sx = Math.round(cx)
    const sy = Math.round(cy)
    const w = fb.width
    const h = fb.height
    const scale = HALO_PEAK * keep
    for (let row = 0; row < stamp.rowDy.length; row++) {
      const py = sy + stamp.rowDy[row]
      if (py < 0 || py >= h) {
        continue
      }
      const end = stamp.rowEnd[row]
      for (let k = stamp.rowStart[row]; k < end; k++) {
        const px = sx + stamp.dx[k]
        if (px < 0 || px >= w) {
          continue
        }
        const amount = (scale * stamp.v[k] + BAYER4[((py & 3) << 2) | (px & 3)]) | 0
        if (amount > 0) {
          this.deposit(py * w + px, amount)
        }
      }
    }
  }

  private stampFor(radius: number): HaloStamp {
    const cached = this.stamps.get(radius)
    if (cached !== undefined) {
      return cached
    }
    if (this.stamps.size >= HALO_STAMP_LIMIT) {
      this.stamps.clear()
    }
    const reach = Math.max(1, Math.round(radius * HALO_REACH))
    const dx: number[] = []
    const dy: number[] = []
    const v: number[] = []
    const rowDy: number[] = []
    const rowStart: number[] = []
    const rowEnd: number[] = []
    for (let j = -reach; j <= reach; j++) {
      const start = dx.length
      for (let i = -reach; i <= reach; i++) {
        const r = Math.hypot(i, j)
        if (r > reach) {
          continue
        }
        const taper = 1 - (r / reach) * (r / reach)
        const value = tabulatedProfile((r / radius) * HALOS.concentration) * taper * taper
        if (value <= 0) {
          continue
        }
        dx.push(i)
        dy.push(j)
        v.push(value)
      }
      if (dx.length > start) {
        rowDy.push(j)
        rowStart.push(start)
        rowEnd.push(dx.length)
      }
    }
    const made: HaloStamp = {
      dx: Int16Array.from(dx),
      v: Float32Array.from(v),
      rowDy: Int16Array.from(rowDy),
      rowStart: Int32Array.from(rowStart),
      rowEnd: Int32Array.from(rowEnd),
    }
    this.stamps.set(radius, made)
    return made
  }
}

export function nfwProjected(x: number): number {
  const u = Math.max(NFW_CUSP_FLOOR, x)
  if (Math.abs(u - 1) < 1e-6) {
    return NFW_EDGE
  }
  const sq = u * u - 1
  if (u < 1) {
    return (1 - (2 / Math.sqrt(1 - u * u)) * Math.atanh(Math.sqrt((1 - u) / (1 + u)))) / sq
  }
  return (1 - (2 / Math.sqrt(sq)) * Math.atan(Math.sqrt((u - 1) / (u + 1)))) / sq
}

export function haloProfile(x: number): number {
  return Math.min(NFW_PROFILE_CAP, nfwProjected(x) / NFW_EDGE)
}

let profileTable: Float32Array | null = null

function tabulatedProfile(x: number): number {
  const top = HALOS.concentration * HALO_REACH
  if (profileTable === null) {
    profileTable = new Float32Array(PROFILE_SAMPLES)
    for (let i = 0; i < PROFILE_SAMPLES; i++) {
      profileTable[i] = haloProfile(Math.max(1e-6, (i / (PROFILE_SAMPLES - 1)) * top))
    }
  }
  if (x >= top) {
    return profileTable[PROFILE_SAMPLES - 1]
  }
  const at = (x / top) * (PROFILE_SAMPLES - 1)
  const i = Math.floor(at)
  const frac = at - i
  return profileTable[i] + (profileTable[i + 1] - profileTable[i]) * frac
}

export function bucketRadius(radius: number): number {
  return Math.max(HALO_MIN_PX, Math.round(Math.pow(HALO_BUCKET, Math.round(Math.log(radius) / Math.log(HALO_BUCKET)))))
}

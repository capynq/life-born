import { Kind } from '../sim/bodies'
import { bayer, rampIndex } from './dither'
import { systemViewAlpha, type Camera } from './camera'
import { ART_SCALE } from '../config'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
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

interface DensityStyle {
  kind: number
  ramp: readonly number[]
  floor: number
  span: number
  largeTone: number
  emissive: boolean
}

export class DensityLayer {
  private width = 0
  private height = 0
  private density: Uint16Array = new Uint16Array(0)
  private touched: Uint32Array = new Uint32Array(0)
  private touchedCount = 0

  constructor(private readonly style: DensityStyle) {}

  draw(fb: Framebuffer, bodies: BodyView, cam: Camera): void {
    this.ensure(fb.width, fb.height)
    const { kind, ramp, largeTone, emissive, floor, span } = this.style
    const w = fb.width
    const h = fb.height
    const keep = 1 - SYSTEM_THIN_MAX * systemViewAlpha(cam.zoom * ART_SCALE)
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== kind) {
        continue
      }
      const sx = Math.round(cam.worldToScreenX(bodies.x[i]))
      const sy = Math.round(cam.worldToScreenY(bodies.y[i]))
      const size = cam.zoom * bodies.radius[i]
      if (size >= LARGE_DUST_PX) {
        const radius = Math.min(LARGE_DUST_MAX_RADIUS, size * 0.5)
        if (keep >= 1) {
          rampCircle(fb, sx, sy, radius, ramp, largeTone)
        } else {
          rampDiscKept(fb, sx, sy, radius, ramp, largeTone, keep)
        }
        continue
      }
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
        continue
      }
      if (keep < 1 && keep <= bayer(sx, sy)) {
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
  constructor() {
    super({ kind: Kind.Dust, ramp: RAMP.dust, floor: 0.15, span: 0.85, largeTone: 0.75, emissive: true })
  }
}

export class DarkMatterLayer extends DensityLayer {
  constructor() {
    super({ kind: Kind.DarkMatter, ramp: RAMP.magenta, floor: 0.1, span: 0.9, largeTone: 0.4, emissive: false })
  }
}

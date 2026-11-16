import { Kind } from '../sim/bodies'
import { rampIndex } from './dither'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { rampCircle } from './raster'
import type { BodyView } from './view'

const LARGE_DUST_PX = 1.5
const LARGE_DUST_MAX_RADIUS = 3
const LARGE_DUST_TONE = 0.75
const DENSITY_CAP = 65535

export class DustLayer {
  private width = 0
  private height = 0
  private density: Uint16Array = new Uint16Array(0)
  private touched: Uint32Array = new Uint32Array(0)
  private touchedCount = 0

  draw(fb: Framebuffer, bodies: BodyView, cam: Camera): void {
    this.ensure(fb.width, fb.height)
    const w = fb.width
    const h = fb.height
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.Dust) {
        continue
      }
      const sx = Math.round(cam.worldToScreenX(bodies.x[i]))
      const sy = Math.round(cam.worldToScreenY(bodies.y[i]))
      const size = cam.zoom * bodies.radius[i]
      if (size >= LARGE_DUST_PX) {
        rampCircle(fb, sx, sy, Math.min(LARGE_DUST_MAX_RADIUS, size * 0.5), RAMP.dust, LARGE_DUST_TONE)
        continue
      }
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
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
      const t = Math.min(1, Math.log2(1 + d) / 4)
      const color = rampIndex(RAMP.dust, 0.15 + 0.85 * t, x, y)
      fb.set(x, y, color)
      if (d >= 3) {
        fb.emit(x, y, color, 0.06 * Math.min(d, 12))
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

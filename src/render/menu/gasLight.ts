import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import type { ScenePose } from './menuTypes'

/* Gas thins to this many cells of the picture a cell of the light buffer. */
export const GAS_CELL = 2
const LEAST = 0.02

export interface GasTone {
  inks: readonly number[]
  gain: number
  /* This much gas in a cell is as bright as it gets, and the brightest ink is this share of the row. */
  full: number
  most: number
  glowFrom: number
  glow: number
}

/* Points of gas laid into soft cells and painted as dithered inks, faint threads beside bright knots. */
export class GasLight {
  private w = 0
  private h = 0
  private light = new Float32Array(0)
  private blurred = new Float32Array(0)

  begin(width: number, height: number): void {
    this.w = Math.ceil(width / GAS_CELL)
    this.h = Math.ceil(height / GAS_CELL)
    if (this.light.length !== this.w * this.h) {
      this.light = new Float32Array(this.w * this.h)
      this.blurred = new Float32Array(this.w * this.h)
      return
    }
    this.light.fill(0)
  }

  add(px: number, py: number, m: number): void {
    const { w, h, light } = this
    const fx = px / GAS_CELL - 0.5
    const fy = py / GAS_CELL - 0.5
    const x = Math.floor(fx)
    const y = Math.floor(fy)
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) {
      return
    }
    const u = fx - x
    const v = fy - y
    const o = y * w + x
    light[o] += m * (1 - u) * (1 - v)
    light[o + 1] += m * u * (1 - v)
    light[o + w] += m * (1 - u) * v
    light[o + w + 1] += m * u * v
  }

  /* A round cloud of `reach` art pixels that carries `m` in all; it thins so evenly that many in one place make a slope, not a plate. */
  cloud(px: number, py: number, m: number, reach: number): void {
    const { w, h, light } = this
    const r = Math.max(1, reach / GAS_CELL)
    const cx = px / GAS_CELL
    const cy = py / GAS_CELL
    const peak = (15 * m) / (Math.PI * r * r)
    for (let y = Math.max(0, Math.ceil(cy - r - 0.5)); y <= Math.min(h - 1, cy + r - 0.5); y++) {
      const down = (y + 0.5 - cy) ** 2
      for (let x = Math.max(0, Math.ceil(cx - r - 0.5)); x <= Math.min(w - 1, cx + r - 0.5); x++) {
        const dx = x + 0.5 - cx
        const far = dx * dx + down
        if (far < r * r) {
          const d = 1 - Math.sqrt(far) / r
          light[y * w + x] += peak * d * d * d * d
        }
      }
    }
  }

  paint(fb: Framebuffer, p: ScenePose, tone: GasTone): void {
    const { w, h, blurred } = this
    const x0 = Math.max(0, Math.floor((p.cx - p.w / 2) / GAS_CELL) - 1)
    const x1 = Math.min(w - 1, Math.ceil((p.cx + p.w / 2) / GAS_CELL) + 1)
    const y0 = Math.max(0, Math.floor((p.cy - p.h / 2) / GAS_CELL) - 1)
    const y1 = Math.min(h - 1, Math.ceil((p.cy + p.h / 2) / GAS_CELL) + 1)
    this.soften(x0, x1, y0, y1)
    const last = tone.inks.length - 1
    const top = 1 / Math.log(1 + tone.full)
    for (let y = y0 * GAS_CELL; y < Math.min(fb.height, (y1 + 1) * GAS_CELL); y++) {
      for (let x = x0 * GAS_CELL; x < Math.min(fb.width, (x1 + 1) * GAS_CELL); x++) {
        const near = blurred[(y >> 1) * w + (x >> 1)]
        if (near < LEAST) {
          continue
        }
        const v = Math.min(tone.most, Math.log(1 + near * tone.gain) * top) * last
        const i = Math.floor(v)
        const ink = v - i > bayer(x, y) ? i + 1 : i
        if (ink > 0) {
          fb.pixels[y * fb.width + x] = tone.inks[ink]
          if (v / last > tone.glowFrom) {
            fb.emit(x, y, tone.inks[ink], (v / last - tone.glowFrom) * tone.glow)
          }
        }
      }
    }
  }

  /* Each cell takes in its neighbours, once along and once down. */
  private soften(x0: number, x1: number, y0: number, y1: number): void {
    const { light: from, blurred: to, w } = this
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = y * w + x
        to[o] = from[o] * 0.4 + ((x > 0 ? from[o - 1] : 0) + (x < w - 1 ? from[o + 1] : 0)) * 0.24 + ((x > 1 ? from[o - 2] : 0) + (x < w - 2 ? from[o + 2] : 0)) * 0.06
      }
    }
    from.set(to)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = y * w + x
        to[o] = from[o] * 0.4 + ((y > y0 ? from[o - w] : 0) + (y < y1 ? from[o + w] : 0)) * 0.24 + ((y > y0 + 1 ? from[o - 2 * w] : 0) + (y < y1 - 1 ? from[o + 2 * w] : 0)) * 0.06
      }
    }
  }
}

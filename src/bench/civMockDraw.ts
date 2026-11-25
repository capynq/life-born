import { wrap } from './civMockTrack'
import type { CivState } from './civMockState'
import { LIFE, type Fx } from './civMockFx'
import { rgbOf } from './civMockText'

/* The mock's pixel map: a low-res canvas the page scales up with no smoothing. Dark ground, dim star points, galaxy glow, then per owned light a dithered tint disc (nearest light wins each pixel, so two hues meet on a line that is drawn brighter), a ring on each live civ's home light, and the short overlays from Fx. */

export interface View {
  cx: number
  cy: number
  scale: number
  size: number
}

export interface Glow {
  x: number
  y: number
  radius: number
  strength: number
}

export interface Frame {
  view: View
  x: Float64Array
  y: Float64Array
  alive: Uint8Array
  state: CivState
  fx: Fx
  glows: Glow[]
  tintRadius: number
  clock: number
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const GROUND: readonly number[] = [5, 6, 12]
const GLOW: readonly number[] = [42, 40, 58]
const STAR: readonly number[] = [70, 78, 108]
const EMBER: readonly number[] = [255, 118, 48]
const NONE = -1

function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  return (h ^ (h >>> 12)) >>> 0
}

export class MapRenderer {
  readonly canvas = document.createElement('canvas')
  private readonly ctx: CanvasRenderingContext2D
  private image: ImageData
  private w = 1
  private h = 1
  private glow = new Float32Array(1)
  private item = new Int32Array(1)
  private dist = new Float32Array(1)
  private sx = new Float32Array(0)
  private sy = new Float32Array(0)
  private stamp = { x: new Float32Array(0), y: new Float32Array(0), civ: new Int32Array(0), hue: new Int32Array(0), level: new Float32Array(0), shade: new Uint8Array(0), warm: new Float32Array(0) }

  constructor() {
    const ctx = this.canvas.getContext('2d')
    if (ctx === null) {
      throw new Error('Life-Born: civ mock needs a 2d canvas')
    }
    this.ctx = ctx
    this.image = ctx.createImageData(1, 1)
    this.resize(1, 1)
  }

  get width(): number {
    return this.w
  }

  get height(): number {
    return this.h
  }

  resize(w: number, h: number): void {
    this.w = Math.max(1, w)
    this.h = Math.max(1, h)
    this.canvas.width = this.w
    this.canvas.height = this.h
    this.image = this.ctx.createImageData(this.w, this.h)
    this.glow = new Float32Array(this.w * this.h)
    this.item = new Int32Array(this.w * this.h)
    this.dist = new Float32Array(this.w * this.h)
  }

  private put(x: number, y: number, rgb: readonly number[], a: number): void {
    const ix = Math.round(x)
    const iy = Math.round(y)
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h || a <= 0) {
      return
    }
    const d = this.image.data
    const i = (iy * this.w + ix) * 4
    d[i] += (rgb[0] - d[i]) * a
    d[i + 1] += (rgb[1] - d[i + 1]) * a
    d[i + 2] += (rgb[2] - d[i + 2]) * a
  }

  private ring(cx: number, cy: number, r: number, rgb: readonly number[], a: number): void {
    const steps = Math.max(12, Math.round(r * 7))
    for (let k = 0; k < steps; k++) {
      const t = (k / steps) * Math.PI * 2
      this.put(cx + Math.cos(t) * r, cy + Math.sin(t) * r, rgb, a)
    }
  }

  private paintGround(frame: Frame): void {
    const { w, h, glow } = this
    glow.fill(0)
    const { view } = frame
    for (const g of frame.glows) {
      const gx = w / 2 + wrap(g.x - view.cx, view.size) * view.scale
      const gy = h / 2 + wrap(g.y - view.cy, view.size) * view.scale
      const r = Math.max(2, g.radius * view.scale)
      const x0 = Math.max(0, Math.floor(gx - r))
      const x1 = Math.min(w - 1, Math.ceil(gx + r))
      const y0 = Math.max(0, Math.floor(gy - r))
      const y1 = Math.min(h - 1, Math.ceil(gy + r))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = Math.hypot(x - gx, y - gy) / r
          if (d < 1) {
            glow[y * w + x] += (1 - d) * (1 - d) * g.strength
          }
        }
      }
    }
    const data = this.image.data
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const level = Math.min(3, Math.floor(glow[i] * 3 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16)) / 3
        for (let c = 0; c < 3; c++) {
          data[i * 4 + c] = GROUND[c] + (GLOW[c] - GROUND[c]) * level
        }
        data[i * 4 + 3] = 255
      }
    }
  }

  private collect(frame: Frame): number {
    const { state, fx, view } = frame
    const n = frame.x.length
    const cap = n + fx.embers.length
    if (this.sx.length < n) {
      this.sx = new Float32Array(n)
      this.sy = new Float32Array(n)
    }
    if (this.stamp.x.length < cap) {
      this.stamp = { x: new Float32Array(cap), y: new Float32Array(cap), civ: new Int32Array(cap), hue: new Int32Array(cap), level: new Float32Array(cap), shade: new Uint8Array(cap), warm: new Float32Array(cap) }
    }
    const s = this.stamp
    const flick = Math.floor(frame.clock * 2.4)
    let count = 0
    for (let i = 0; i < n; i++) {
      this.sx[i] = this.w / 2 + wrap(frame.x[i] - view.cx, view.size) * view.scale
      this.sy[i] = this.h / 2 + wrap(frame.y[i] - view.cy, view.size) * view.scale
      const civ = state.owner[i]
      if (civ < 0 || frame.alive[i] === 0) {
        continue
      }
      const info = state.civs.get(civ)
      s.x[count] = this.sx[i]
      s.y[count] = this.sy[i]
      s.civ[count] = civ
      s.hue[count] = info?.hue ?? 0
      s.level[count] = fx.levelOf(civ) * fx.fade[i]
      s.shade[count] = info?.pattern === 'civilWar' ? hash(i, flick) & 1 : 0
      s.warm[count] = info !== undefined && info.pattern === 'darkAge' && info.phase === 0 ? 0.5 : 0
      count++
    }
    for (const e of fx.embers) {
      const u = e.age / LIFE.ember
      const wobble = 0.75 + 0.25 * Math.sin(frame.clock * 7 + e.light)
      s.x[count] = this.sx[e.light]
      s.y[count] = this.sy[e.light]
      s.civ[count] = -2
      s.hue[count] = e.hue
      s.level[count] = (1 - u) * (1 - u) * 0.75 * wobble
      s.shade[count] = 0
      s.warm[count] = 1
      count++
    }
    return count
  }

  private paintTint(frame: Frame, count: number): void {
    const { w, h, item, dist } = this
    item.fill(NONE)
    dist.fill(Infinity)
    const s = this.stamp
    const radius = Math.min(9, Math.max(3.2, frame.tintRadius * frame.view.scale))
    const r2 = radius * radius
    for (let k = 0; k < count; k++) {
      if (s.level[k] <= 0.01) {
        continue
      }
      const x0 = Math.max(0, Math.floor(s.x[k] - radius))
      const x1 = Math.min(w - 1, Math.ceil(s.x[k] + radius))
      const y0 = Math.max(0, Math.floor(s.y[k] - radius))
      const y1 = Math.min(h - 1, Math.ceil(s.y[k] + radius))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d2 = (x - s.x[k]) ** 2 + (y - s.y[k]) ** 2
          const i = y * w + x
          if (d2 < r2 && d2 < dist[i]) {
            dist[i] = d2
            item[i] = k
          }
        }
      }
    }
    const data = this.image.data
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const k = item[i]
        if (k < 0) {
          continue
        }
        const d = Math.sqrt(dist[i]) / radius
        const cover = s.level[k] * (1 - d * d * 0.75)
        if (cover <= (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) {
          continue
        }
        const hue = rgbOf(s.hue[k])
        const lift = s.shade[k] === 1 ? 0.45 : 0
        const warm = s.warm[k]
        for (let c = 0; c < 3; c++) {
          const own = hue[c] + (255 - hue[c]) * lift
          const tone = own + (EMBER[c] * 0.6 + hue[c] * 0.4 - own) * warm
          data[i * 4 + c] += (tone - data[i * 4 + c]) * 0.5
        }
      }
    }
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const i = y * w + x
        const a = item[i]
        if (a < 0 || s.civ[a] < 0) {
          continue
        }
        for (const j of [i + 1, i + w]) {
          const b = item[j]
          if (b >= 0 && s.civ[b] >= 0 && s.civ[b] !== s.civ[a]) {
            this.borderPixel(i, s.hue[a], s.hue[b])
            this.borderPixel(j, s.hue[a], s.hue[b])
          }
        }
      }
    }
  }

  private borderPixel(i: number, hueA: number, hueB: number): void {
    const a = rgbOf(hueA)
    const b = rgbOf(hueB)
    const data = this.image.data
    for (let c = 0; c < 3; c++) {
      const tone = (a[c] + b[c]) * 0.5 * 0.75 + 70
      data[i * 4 + c] += (tone - data[i * 4 + c]) * 0.8
    }
  }

  private paintLights(frame: Frame): void {
    const { state, fx } = frame
    for (let i = 0; i < frame.x.length; i++) {
      if (frame.alive[i] === 0) {
        continue
      }
      const civ = state.owner[i]
      const bright = 0.7 + (hash(i, 7) % 100) / 220
      if (civ >= 0) {
        const hue = rgbOf(state.civs.get(civ)?.hue ?? 0)
        const lift = 0.35 + 0.35 * fx.fade[i]
        this.put(this.sx[i], this.sy[i], [hue[0] + (255 - hue[0]) * lift, hue[1] + (255 - hue[1]) * lift, hue[2] + (255 - hue[2]) * lift], 0.85)
      } else {
        this.put(this.sx[i], this.sy[i], [STAR[0] * bright, STAR[1] * bright, STAR[2] * bright], 0.9)
      }
    }
  }

  private paintRings(frame: Frame): void {
    const { mark, markHue } = frame.state
    for (let i = 0; i < mark.length; i++) {
      if (mark[i] >= 0 && frame.alive[i] === 1) {
        this.ring(this.sx[i], this.sy[i], 3, rgbOf(markHue[i]), 0.4)
      }
    }
    for (const f of frame.fx.fades) {
      if (frame.alive[f.light] === 1) {
        this.ring(this.sx[f.light], this.sy[f.light], 3, rgbOf(f.hue), 0.4 * (1 - f.age / LIFE.fadeMark))
      }
    }
    for (const p of frame.state.flights.values()) {
      if (frame.alive[p.from] === 1 && frame.alive[p.to] === 1 && frame.state.now < p.t1) {
        const u = Math.max(0, (frame.state.now - p.t0) / (p.t1 - p.t0))
        this.put(this.sx[p.from] + (this.sx[p.to] - this.sx[p.from]) * u, this.sy[p.from] + (this.sy[p.to] - this.sy[p.from]) * u, rgbOf(p.hue), 0.3)
      }
    }
    for (const civ of frame.state.civs.values()) {
      if (civ.home < 0 || civ.ended >= 0 || frame.alive[civ.home] === 0) {
        continue
      }
      const hue = rgbOf(civ.hue)
      this.ring(this.sx[civ.home], this.sy[civ.home], 4.5, hue, 0.8)
    }
  }

  private paintFx(frame: Frame): void {
    const { fx } = frame
    for (const p of fx.pulses) {
      if (frame.alive[p.light] === 0) {
        continue
      }
      const u = p.age / p.life
      const hue = rgbOf(p.hue)
      const light = [hue[0] + (255 - hue[0]) * 0.4, hue[1] + (255 - hue[1]) * 0.4, hue[2] + (255 - hue[2]) * 0.4]
      const x = this.sx[p.light]
      const y = this.sy[p.light]
      switch (p.kind) {
        case 'settle':
          this.ring(x, y, 1.5 + 6 * u, light, (1 - u) * 0.9)
          break
        case 'lose':
          this.ring(x, y, 6 - 4.5 * u, [200, 200, 210], (1 - u) * 0.7)
          break
        case 'found':
          this.ring(x, y, 3 + 16 * u, light, (1 - u) * 0.9)
          this.ring(x, y, 3 + 10 * u, hue, (1 - u) * 0.9)
          break
        case 'split':
          this.ring(x, y, 3 + 12 * u, [255, 255, 255], (1 - u) * 0.9)
          this.ring(x, y, 2 + 7 * u, hue, (1 - u))
          break
        case 'meet':
          this.ring(x, y, 4 + 10 * u, [235, 235, 245], (1 - u) * 0.8)
          break
      }
    }
    for (const s of fx.ships) {
      if (frame.alive[s.from] === 0 || frame.alive[s.to] === 0) {
        continue
      }
      const u = Math.min(1, s.age / LIFE.ship)
      const hue = rgbOf(s.hue)
      const x = this.sx[s.from] + (this.sx[s.to] - this.sx[s.from]) * u
      const y = this.sy[s.from] + (this.sy[s.to] - this.sy[s.from]) * u
      const trail = Math.max(0, u - 0.08)
      this.put(this.sx[s.from] + (this.sx[s.to] - this.sx[s.from]) * trail, this.sy[s.from] + (this.sy[s.to] - this.sy[s.from]) * trail, hue, 0.45)
      this.put(x, y, [hue[0] * 0.8 + 50, hue[1] * 0.8 + 50, hue[2] * 0.8 + 50], 0.8)
    }
  }

  render(frame: Frame): void {
    this.paintGround(frame)
    const count = this.collect(frame)
    this.paintTint(frame, count)
    this.paintLights(frame)
    this.paintRings(frame)
    this.paintFx(frame)
    this.ctx.putImageData(this.image, 0, 0)
  }

  screenOf(index: number): { x: number; y: number } {
    return { x: this.sx[index], y: this.sy[index] }
  }
}

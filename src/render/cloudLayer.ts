import { gaussBlurPlane } from './cloudBlur'
import { afterglowMottle, type OpeningLook, type Rgba } from './opening'
import { glowFalloff, glowGrain, type GlowOrigin } from './bangGlow'

export const CLOUD_SHIFT = 2
export const CLOUD_FACTOR = 1 << CLOUD_SHIFT

export type NebulaeLevel = 'off' | 'low' | 'normal' | 'vivid'
export type CloudLevel = Exclude<NebulaeLevel, 'off'>

export const NEBULAE_LEVELS: readonly NebulaeLevel[] = ['off', 'low', 'normal', 'vivid']
export const DEFAULT_NEBULAE: NebulaeLevel = 'normal'

interface HazeStyle {
  cap: number
  gain: number
}

const HAZE: Readonly<Record<CloudLevel, HazeStyle>> = {
  low: { cap: 0.2, gain: 0.6 },
  normal: { cap: 0.35, gain: 1 },
  vivid: { cap: 0.55, gain: 1.7 },
}
const BACKDROP_GAIN: Readonly<Record<CloudLevel, number>> = { low: 0.6, normal: 1, vivid: 1.4 }
const BACKDROP_MOTTLE = 0.5
const NO_RGBA: Rgba = { r: 0, g: 0, b: 0, a: 0 }
const ABSORB_CAP_RATIO = 0.6
const ABSORB_GAIN = 1.2
const BLOB_MAX_SIGMA = 24
const BLOB_CUTOFF_SIGMA = 2
const BLOB_MIN_WEIGHT = 1e-3
const THREAD_CAP = 0.16
const THREAD_TINT: readonly [number, number, number] = [0.62, 0.6, 0.98]
const THREAD_KNOT_MIN = 0.25
const THREAD_BRIDGE_MIN = 0.1
const THREAD_REACH_CELLS = 22
const THREAD_KNOTS = 40
const THREAD_NEIGHBOURS = 2
const THREAD_FADE_S = 3
const THREAD_FADE_STEP_MAX_S = 0.5
const THREAD_MIN_LEVEL = 0.01

export class CloudLayer {
  width = 0
  height = 0
  level: CloudLevel = 'normal'
  active = false
  hasEmission = false
  hasAbsorb = false
  rgba: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0)
  shade: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0)
  hasBackdrop = false
  backdrop: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0)
  hasSpot = false
  spot: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0)
  spotWidth = 0
  spotHeight = 0
  private spotDirty = false
  private backdropOn = false
  private threadLevel = 0
  private threadClock = Number.NaN
  private hot: Rgba = NO_RGBA
  private afterglow: Rgba = NO_RGBA
  private mottle = 0
  private glowOrigin: GlowOrigin = { x: 0, y: 0 }
  private steadyAfter = Number.NaN
  private steadyMottle = Number.NaN
  private glowDirty = false
  private absorbDirty = false
  private glow: Float32Array = new Float32Array(0)
  private glowScratch: Float32Array = new Float32Array(0)
  private field: Float32Array = new Float32Array(0)
  private fieldScratch: Float32Array = new Float32Array(0)

  ensure(artWidth: number, artHeight: number): void {
    if (artWidth !== this.spotWidth || artHeight !== this.spotHeight) {
      this.spotWidth = artWidth
      this.spotHeight = artHeight
      this.spot = new Uint8ClampedArray(artWidth * artHeight * 4)
      this.spotDirty = false
    }
    const w = Math.ceil(artWidth / CLOUD_FACTOR)
    const h = Math.ceil(artHeight / CLOUD_FACTOR)
    if (w === this.width && h === this.height) {
      return
    }
    this.width = w
    this.height = h
    const n = w * h
    this.glow = new Float32Array(n * 3)
    this.glowScratch = new Float32Array(n * 3)
    this.field = new Float32Array(n * 3)
    this.fieldScratch = new Float32Array(n * 3)
    this.rgba = new Uint8ClampedArray(n * 4)
    this.shade = new Uint8ClampedArray(n * 4)
    this.backdrop = new Uint8ClampedArray(n * 4)
    this.steadyAfter = Number.NaN
    this.glowDirty = false
    this.absorbDirty = false
    this.active = false
    this.hasEmission = false
    this.hasAbsorb = false
    this.hasBackdrop = false
    this.hasSpot = false
    this.backdropOn = false
  }

  setLevel(level: NebulaeLevel): void {
    if (level !== 'off') {
      this.level = level
    }
  }

  setBackdrop(look: OpeningLook, origin: GlowOrigin): void {
    this.hot = look.hot
    this.afterglow = look.afterglow
    this.mottle = look.mottle
    this.glowOrigin = { x: origin.x / CLOUD_FACTOR, y: origin.y / CLOUD_FACTOR }
    this.backdropOn = true
  }

  setThreads(on: boolean, realTime: number): void {
    const dt = Number.isFinite(this.threadClock) ? Math.min(THREAD_FADE_STEP_MAX_S, Math.max(0, realTime - this.threadClock)) : THREAD_FADE_S
    this.threadClock = realTime
    const step = dt / THREAD_FADE_S
    this.threadLevel = on ? Math.min(1, this.threadLevel + step) : Math.max(0, this.threadLevel - step)
  }

  clear(): void {
    if (this.glowDirty || this.absorbDirty) {
      this.glow.fill(0)
      this.field.fill(0)
    }
    if (this.spotDirty) {
      this.spot.fill(0)
    }
    this.glowDirty = false
    this.absorbDirty = false
    this.spotDirty = false
    this.backdropOn = false
    this.active = false
    this.hasEmission = false
    this.hasAbsorb = false
    this.hasBackdrop = false
    this.hasSpot = false
  }

  setSpot(cx: number, cy: number, radius: number, alpha: number, rgb: readonly number[]): void {
    if (alpha <= 0 || radius <= 0 || this.spotWidth === 0) {
      return
    }
    const w = this.spotWidth
    const h = this.spotHeight
    const x0 = Math.max(0, Math.floor(cx - radius))
    const x1 = Math.min(w - 1, Math.ceil(cx + radius))
    const y0 = Math.max(0, Math.floor(cy - radius))
    const y1 = Math.min(h - 1, Math.ceil(cy + radius))
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const t = 1 - Math.sqrt(dx * dx + dy * dy) / radius
        if (t <= 0) {
          continue
        }
        const a = alpha * t * t * (3 - 2 * t)
        const q = (y * w + x) * 4
        if (channelByte(a) <= this.spot[q + 3]) {
          continue
        }
        this.spot[q] = channelByte(rgb[0])
        this.spot[q + 1] = channelByte(rgb[1])
        this.spot[q + 2] = channelByte(rgb[2])
        this.spot[q + 3] = channelByte(a)
      }
    }
    this.spotDirty = true
    this.hasSpot = true
  }

  depositGlow(cx: number, cy: number, r: number, g: number, b: number, amount: number): void {
    if (amount <= 0 || cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) {
      return
    }
    const o = (cy * this.width + cx) * 3
    this.glow[o] += r * amount
    this.glow[o + 1] += g * amount
    this.glow[o + 2] += b * amount
    this.field[o] += amount
    this.glowDirty = true
  }

  depositBlob(cx: number, cy: number, sigma: number, r: number, g: number, b: number, amount: number): void {
    this.splat(cx, cy, sigma, amount, r, g, b, false)
  }

  depositAbsorbBlob(cx: number, cy: number, sigma: number, amount: number): void {
    this.splat(cx, cy, sigma, amount, 0, 0, 0, true)
  }

  private splat(cx: number, cy: number, sigma: number, amount: number, r: number, g: number, b: number, absorb: boolean): void {
    if (amount <= 0 || sigma <= 0) {
      return
    }
    const s = Math.min(sigma, BLOB_MAX_SIGMA)
    const reach = BLOB_CUTOFF_SIGMA * s
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(this.width - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(this.height - 1, Math.ceil(cy + reach))
    const inv = 1 / (2 * s * s)
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const w = Math.exp(-(dx * dx + dy * dy) * inv)
        if (w < BLOB_MIN_WEIGHT) {
          continue
        }
        if (absorb) {
          this.depositAbsorb(x, y, amount * w)
        } else {
          this.depositGlow(x, y, r, g, b, amount * w)
        }
      }
    }
  }

  depositAbsorb(cx: number, cy: number, amount: number): void {
    if (amount <= 0 || cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) {
      return
    }
    this.field[(cy * this.width + cx) * 3 + 1] += amount
    this.absorbDirty = true
  }

  finish(): void {
    this.hasEmission = this.glowDirty
    this.hasAbsorb = this.absorbDirty
    this.hasBackdrop = this.backdropOn
    this.active = this.hasEmission || this.hasAbsorb || this.hasBackdrop || this.hasSpot
    if (!this.active) {
      return
    }
    if (this.hasBackdrop) {
      this.composeBackdrop()
    }
    if (!this.hasEmission && !this.hasAbsorb) {
      return
    }
    const w = this.width
    const h = this.height
    if (this.hasEmission) {
      gaussBlurPlane(this.glow, this.glowScratch, w, h)
    }
    gaussBlurPlane(this.field, this.fieldScratch, w, h, this.hasAbsorb ? 2 : 1)
    const style = HAZE[this.level]
    const absorbCap = style.cap * ABSORB_CAP_RATIO
    const emission = this.rgba
    const shade = this.shade
    const n = w * h
    for (let i = 0; i < n; i++) {
      const o = i * 3
      const q = i * 4
      const d = this.field[o]
      if (d === 0 && this.field[o + 1] === 0) {
        emission[q] = emission[q + 1] = emission[q + 2] = emission[q + 3] = shade[q + 3] = 0
        continue
      }
      const hazeA = d > 0 ? style.cap * (1 - Math.exp(-style.gain * d)) : 0
      const absorbA = this.field[o + 1] > 0 ? absorbCap * (1 - Math.exp(-ABSORB_GAIN * this.field[o + 1])) : 0
      const scale = hazeA > 0 ? 1 / d : 0
      emission[q] = channelByte(this.glow[o] * scale)
      emission[q + 1] = channelByte(this.glow[o + 1] * scale)
      emission[q + 2] = channelByte(this.glow[o + 2] * scale)
      emission[q + 3] = channelByte(hazeA)
      shade[q + 3] = channelByte(absorbA)
    }
    if (this.hasEmission && this.threadLevel > THREAD_MIN_LEVEL) {
      this.paintThreads()
    }
  }

  private paintThreads(): void {
    const w = this.width
    const h = this.height
    const f = this.field
    let peak = 0
    for (let i = 0; i < w * h; i++) {
      peak = Math.max(peak, f[i * 3])
    }
    if (!(peak > 0)) {
      return
    }
    const density = (x: number, y: number) => f[(y * w + x) * 3] / peak
    const knots: { x: number; y: number; v: number }[] = []
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const v = density(x, y)
        if (v < THREAD_KNOT_MIN) {
          continue
        }
        let top = true
        for (let dy = -1; dy <= 1 && top; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (density(x + dx, y + dy) > v) {
              top = false
              break
            }
          }
        }
        if (top) {
          knots.push({ x, y, v })
        }
      }
    }
    knots.sort((p, q) => q.v - p.v)
    const kept = knots.slice(0, THREAD_KNOTS)
    const reach2 = THREAD_REACH_CELLS * THREAD_REACH_CELLS
    const seen = new Set<number>()
    for (let i = 0; i < kept.length; i++) {
      const a = kept[i]
      const near = kept
        .map((b, j) => ({ j, d2: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 }))
        .filter((e) => e.j !== i && e.d2 > 0 && e.d2 <= reach2)
        .sort((p, q) => p.d2 - q.d2)
        .slice(0, THREAD_NEIGHBOURS)
      for (const { j, d2 } of near) {
        const key = Math.min(i, j) * kept.length + Math.max(i, j)
        if (seen.has(key)) {
          continue
        }
        seen.add(key)
        const b = kept[j]
        const steps = Math.ceil(Math.sqrt(d2))
        const path: { x: number; y: number; v: number }[] = []
        let weakest = Infinity
        for (let s = 0; s <= steps; s++) {
          const x = Math.round(a.x + ((b.x - a.x) * s) / steps)
          const y = Math.round(a.y + ((b.y - a.y) * s) / steps)
          const v = density(x, y)
          weakest = Math.min(weakest, v)
          path.push({ x, y, v })
        }
        if (weakest < THREAD_BRIDGE_MIN) {
          continue
        }
        for (const p of path) {
          this.paintThread(p.x, p.y, THREAD_CAP * this.threadLevel * p.v)
        }
      }
    }
  }

  private paintThread(x: number, y: number, a: number): void {
    const q = (y * this.width + x) * 4
    const hazeA = this.rgba[q + 3] / 255
    const total = Math.max(hazeA, a)
    if (a <= 0 || total <= 0) {
      return
    }
    const mix = a / total
    for (let k = 0; k < 3; k++) {
      this.rgba[q + k] = channelByte(this.rgba[q + k] / 255 * (1 - mix) + THREAD_TINT[k] * mix)
    }
    this.rgba[q + 3] = channelByte(Math.max(hazeA, a))
  }

  private composeBackdrop(): void {
    const w = this.width
    const h = this.height
    const gain = BACKDROP_GAIN[this.level]
    const out = this.backdrop
    const hot = this.hot
    const after = this.afterglow
    /* With the bang's glow gone the picture no longer changes, whatever the view does. */
    const steady = hot.a * gain <= 0
    if (steady && after.a * gain === this.steadyAfter && this.mottle === this.steadyMottle) {
      return
    }
    this.steadyAfter = steady ? after.a * gain : Number.NaN
    this.steadyMottle = this.mottle
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const q = (y * w + x) * 4
        const hotA = hot.a * gain * glowFalloff(x, y, w, h, this.glowOrigin) * glowGrain(x, y)
        const afterA = after.a * gain * (1 + this.mottle * BACKDROP_MOTTLE * afterglowMottle(x, y, w, h))
        const total = hotA + afterA
        if (total <= 0) {
          out[q + 3] = 0
          continue
        }
        out[q] = channelByte((hot.r * hotA + after.r * afterA) / total)
        out[q + 1] = channelByte((hot.g * hotA + after.g * afterA) / total)
        out[q + 2] = channelByte((hot.b * hotA + after.b * afterA) / total)
        out[q + 3] = channelByte(total)
      }
    }
  }
}

function channelByte(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)
}

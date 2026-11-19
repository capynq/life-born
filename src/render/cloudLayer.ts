import { blurPass } from './bloom'
import { afterglowMottle, type OpeningLook, type Rgba } from './opening'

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
const BLUR_PASSES = 2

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
  private hot: Rgba = NO_RGBA
  private afterglow: Rgba = NO_RGBA
  private mottle = 0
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

  setBackdrop(look: OpeningLook): void {
    this.hot = look.hot
    this.afterglow = look.afterglow
    this.mottle = look.mottle
    this.backdropOn = true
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
    for (let pass = 0; pass < BLUR_PASSES; pass++) {
      blurPlane(this.glow, this.glowScratch, w, h)
      blurPlane(this.field, this.fieldScratch, w, h)
    }
    const style = HAZE[this.level]
    const absorbCap = style.cap * ABSORB_CAP_RATIO
    const emission = this.rgba
    const shade = this.shade
    const n = w * h
    for (let i = 0; i < n; i++) {
      const o = i * 3
      const q = i * 4
      const d = this.field[o]
      const hazeA = d > 0 ? style.cap * (1 - Math.exp(-style.gain * d)) : 0
      const absorbA = this.field[o + 1] > 0 ? absorbCap * (1 - Math.exp(-ABSORB_GAIN * this.field[o + 1])) : 0
      const scale = hazeA > 0 ? 1 / d : 0
      emission[q] = channelByte(this.glow[o] * scale)
      emission[q + 1] = channelByte(this.glow[o + 1] * scale)
      emission[q + 2] = channelByte(this.glow[o + 2] * scale)
      emission[q + 3] = channelByte(hazeA)
      shade[q + 3] = channelByte(absorbA)
    }
  }

  private composeBackdrop(): void {
    const w = this.width
    const h = this.height
    const gain = BACKDROP_GAIN[this.level]
    const out = this.backdrop
    const hot = this.hot
    const after = this.afterglow
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const q = (y * w + x) * 4
        const hotA = hot.a * gain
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

function blurPlane(a: Float32Array, b: Float32Array, w: number, h: number): void {
  blurPass(a, b, w, h, true)
  blurPass(b, a, w, h, false)
}

function channelByte(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)
}

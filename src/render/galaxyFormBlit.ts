import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { HAZE_BLOB_CELLS, HAZE_BLOB_SIGMA, KNOT_COLOURS, KNOT_HOT, KNOT_SOFT, KNOT_SOLID, OLD_RAMP, YOUNG_FROM, YOUNG_RAMP, YOUNG_TO } from './galaxyForm.constants'
import type { FormSprite } from './galaxyFormSprite'

/* Where and how one sprite lands on screen: its centre and disc radius in art pixels, position angle and axis ratio, a tone gain, the paint alpha, and the crossfade share with its dither half (keep = 1 for pixels where the share beats the shifted Bayer threshold, 0 for the others, -1 for all). */
export interface FormPlace {
  cx: number
  cy: number
  radiusPx: number
  angle: number
  q: number
  gain: number
  alpha: number
  share: number
  keep: number
}

const YOUNG_LAST = YOUNG_RAMP.length - 1
const OLD_LAST = OLD_RAMP.length - 1

/* The screen box of a sprite's lit cells, rotated and tilted as placed, around its centre. */
function halfBox(s: FormSprite, p: FormPlace): { hx: number; hy: number } {
  const u = s.litU * p.radiusPx
  const w = s.litW * p.radiusPx * p.q
  const c = Math.abs(Math.cos(p.angle))
  const n = Math.abs(Math.sin(p.angle))
  return { hx: u * c + w * n, hy: u * n + w * c }
}

function bayerAt(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)]
}

/* Which ramp a cell paints from: old below YOUNG_FROM, young above YOUNG_TO, and an ordered mix only in the band between, so arms and bulge stay solid colours instead of a checker of both. */
function isYoung(young: number, x: number, y: number): boolean {
  if (young <= YOUNG_FROM) {
    return false
  }
  if (young >= YOUNG_TO) {
    return true
  }
  return (young - YOUNG_FROM) / (YOUNG_TO - YOUNG_FROM) > bayerAt(x + 1, y + 2)
}

/* The pixel of the form at sprite cell o, or -1 for none. The paint alpha dims the tone (and the knots) down the ramp, so a fading form stays solid and goes dark from its rim in, never thinning to spaced dots; light below the first step paints nothing, undithered. */
function formPixel(s: FormSprite, o: number, gain: number, alpha: number, x: number, y: number): number {
  const knot = s.knot[o] * alpha
  if (knot > KNOT_SOLID) {
    return s.pink[o] === 1 ? (knot > KNOT_HOT ? KNOT_COLOURS.pinkHot : KNOT_COLOURS.pink) : knot > KNOT_HOT ? KNOT_COLOURS.blueHot : KNOT_COLOURS.blue
  }
  if (knot > KNOT_SOFT && knot > bayerAt(x, y) * 0.8) {
    return s.pink[o] === 1 ? KNOT_COLOURS.pink : KNOT_COLOURS.blueSoft
  }
  const tone = s.tone[o] * gain * alpha
  if (tone <= 0) {
    return -1
  }
  const young = isYoung(s.young[o], x, y)
  const t = tone * (young ? YOUNG_LAST : OLD_LAST)
  const step = Math.floor(t)
  if (step === 0) {
    return -1
  }
  const i = Math.min(young ? YOUNG_LAST : OLD_LAST, t - step > bayerAt(x, y) ? step + 1 : step)
  return young ? YOUNG_RAMP[i] : OLD_RAMP[i]
}

/* Draws the sprite rotated, tilted and scaled into the framebuffer, sampling its fields per screen pixel so the dither stays put on screen. Returns the pixels written. */
export function blitForm(fb: Framebuffer, s: FormSprite, p: FormPlace): number {
  const box = halfBox(s, p)
  const x0 = Math.max(0, Math.floor(p.cx - box.hx))
  const x1 = Math.min(fb.width - 1, Math.ceil(p.cx + box.hx))
  const y0 = Math.max(0, Math.floor(p.cy - box.hy))
  const y1 = Math.min(fb.height - 1, Math.ceil(p.cy + box.hy))
  if (x0 > x1 || y0 > y1 || p.alpha <= 0) {
    return 0
  }
  const res = s.res
  const toCell = res / (2 * s.reach)
  const ca = Math.cos(p.angle)
  const sa = Math.sin(p.angle)
  const invR = 1 / p.radiusPx
  const invRq = invR / p.q
  const pixels = fb.pixels
  const width = fb.width
  let written = 0
  const du = ca * invR * toCell
  const dw = -sa * invRq * toCell
  const mid = s.reach * toCell
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - p.cy
    const dx0 = x0 + 0.5 - p.cx
    let u = (dx0 * ca + dy * sa) * invR * toCell + mid
    let w = (dy * ca - dx0 * sa) * invRq * toCell + mid
    for (let x = x0; x <= x1; x++, u += du, w += dw) {
      if (u < 0 || w < 0 || u >= res || w >= res) {
        continue
      }
      const ix = u | 0
      const iy = w | 0
      if (p.keep >= 0 && (p.share > bayerAt(x + 2, y + 1) ? 1 : 0) !== p.keep) {
        continue
      }
      const index = formPixel(s, iy * res + ix, p.gain, p.alpha, x, y)
      if (index < 0) {
        continue
      }
      pixels[y * width + x] = index
      written++
    }
  }
  return written
}

/* A form a few cloud cells across hazes as one soft blob of the sprite's summed light and colour (cell samples that small would blur into a square). */
function depositHazeBlob(clouds: CloudLayer, s: FormSprite, p: FormPlace, level: number, tint: readonly number[]): void {
  const r = s.hazeTotal[0] * tint[0]
  const g = s.hazeTotal[1] * tint[1]
  const b = s.hazeTotal[2] * tint[2]
  const total = (r + g + b) / 3
  if (total <= 0) {
    return
  }
  const amount = (level * total * p.q) / (2 * Math.PI * HAZE_BLOB_SIGMA * HAZE_BLOB_SIGMA)
  clouds.depositBlob(p.cx / CLOUD_FACTOR, p.cy / CLOUD_FACTOR, (HAZE_BLOB_SIGMA * p.radiusPx) / CLOUD_FACTOR, r / total, g / total, b / total, amount)
}

/* Lays the sprite's haze into the soft cloud layer, one sample per cloud cell, at `level` times its light and tinted by `tint`. */
export function depositFormHaze(clouds: CloudLayer, s: FormSprite, p: FormPlace, level: number, tint: readonly number[]): void {
  if (level <= 0) {
    return
  }
  const f = CLOUD_FACTOR
  if ((s.litU * p.radiusPx) / f < HAZE_BLOB_CELLS) {
    depositHazeBlob(clouds, s, p, level, tint)
    return
  }
  const box = halfBox(s, p)
  const x0 = Math.max(0, Math.floor((p.cx - box.hx) / f))
  const x1 = Math.min(clouds.width - 1, Math.ceil((p.cx + box.hx) / f))
  const y0 = Math.max(0, Math.floor((p.cy - box.hy) / f))
  const y1 = Math.min(clouds.height - 1, Math.ceil((p.cy + box.hy) / f))
  const res = s.res
  const toCell = res / (2 * s.reach)
  const ca = Math.cos(p.angle)
  const sa = Math.sin(p.angle)
  const invR = 1 / p.radiusPx
  const invRq = invR / p.q
  for (let gy = y0; gy <= y1; gy++) {
    const dy = (gy + 0.5) * f - p.cy
    for (let gx = x0; gx <= x1; gx++) {
      const dx = (gx + 0.5) * f - p.cx
      const ix = Math.floor(((dx * ca + dy * sa) * invR + s.reach) * toCell)
      const iy = Math.floor(((dy * ca - dx * sa) * invRq + s.reach) * toCell)
      if (ix < 0 || iy < 0 || ix >= res || iy >= res) {
        continue
      }
      const o = (iy * res + ix) * 3
      const r = s.haze[o] * tint[0]
      const g = s.haze[o + 1] * tint[1]
      const b = s.haze[o + 2] * tint[2]
      const amount = (r + g + b) / 3
      if (amount <= 0) {
        continue
      }
      clouds.depositGlow(gx, gy, r / amount, g / amount, b / amount, amount * level)
    }
  }
}

import type { Bloom } from './bloom'
import { CLOUD_FACTOR, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'

export function composeRGBA(fb: Framebuffer, bloom: Bloom | null, scale: number, clouds: CloudLayer | null = null): Uint8Array {
  const outW = fb.width * scale
  const outH = fb.height * scale
  const out = new Uint8Array(outW * outH * 4)

  for (let oy = 0; oy < outH; oy++) {
    const ay = Math.floor(oy / scale)
    for (let ox = 0; ox < outW; ox++) {
      const ax = Math.floor(ox / scale)
      const p = fb.pixels[ay * fb.width + ax] * 3
      const o = (oy * outW + ox) * 4
      out[o] = PALETTE_RGB[p]
      out[o + 1] = PALETTE_RGB[p + 1]
      out[o + 2] = PALETTE_RGB[p + 2]
      out[o + 3] = 255
    }
  }

  if (clouds !== null && clouds.active) {
    blendClouds(out, outW, outH, scale, clouds)
  }

  if (bloom === null || bloom.width === 0 || bloom.height === 0) {
    return out
  }

  const bw = bloom.width
  const bh = bloom.height
  const f = bloom.factor
  const src = bloom.rgba
  for (let oy = 0; oy < outH; oy++) {
    const by = clamp(((oy + 0.5) / scale) / f - 0.5, 0, bh - 1)
    const y0 = Math.floor(by)
    const y1 = Math.min(bh - 1, y0 + 1)
    const fy = by - y0
    for (let ox = 0; ox < outW; ox++) {
      const bx = clamp(((ox + 0.5) / scale) / f - 0.5, 0, bw - 1)
      const x0 = Math.floor(bx)
      const x1 = Math.min(bw - 1, x0 + 1)
      const fx = bx - x0
      const o = (oy * outW + ox) * 4
      for (let k = 0; k < 3; k++) {
        const top = src[(y0 * bw + x0) * 4 + k] * (1 - fx) + src[(y0 * bw + x1) * 4 + k] * fx
        const bottom = src[(y1 * bw + x0) * 4 + k] * (1 - fx) + src[(y1 * bw + x1) * 4 + k] * fx
        const add = top * (1 - fy) + bottom * fy
        out[o + k] = Math.min(255, Math.round(out[o + k] + add))
      }
    }
  }
  return out
}

function blendClouds(out: Uint8Array, outW: number, outH: number, scale: number, clouds: CloudLayer): void {
  if (clouds.hasEmission) {
    blendPlane(out, outW, outH, scale, clouds.width, clouds.height, clouds.rgba, EMISSION)
  }
  if (clouds.hasAbsorb) {
    blendPlane(out, outW, outH, scale, clouds.width, clouds.height, clouds.shade, ABSORPTION)
  }
}

const EMISSION = 0
const ABSORPTION = 1

function blendPlane(out: Uint8Array, outW: number, outH: number, scale: number, cw: number, ch: number, src: Uint8ClampedArray, mode: number): void {
  for (let oy = 0; oy < outH; oy++) {
    const cy = clamp(((oy + 0.5) / scale) / CLOUD_FACTOR - 0.5, 0, ch - 1)
    const y0 = Math.floor(cy)
    const y1 = Math.min(ch - 1, y0 + 1)
    const fy = cy - y0
    for (let ox = 0; ox < outW; ox++) {
      const cx = clamp(((ox + 0.5) / scale) / CLOUD_FACTOR - 0.5, 0, cw - 1)
      const x0 = Math.floor(cx)
      const x1 = Math.min(cw - 1, x0 + 1)
      const fx = cx - x0
      const i00 = (y0 * cw + x0) * 4
      const i01 = (y0 * cw + x1) * 4
      const i10 = (y1 * cw + x0) * 4
      const i11 = (y1 * cw + x1) * 4
      const a = bilerp(src[i00 + 3], src[i01 + 3], src[i10 + 3], src[i11 + 3], fx, fy) / 255
      if (a <= 0) {
        continue
      }
      const o = (oy * outW + ox) * 4
      if (mode === ABSORPTION) {
        const keep = 1 - a
        for (let k = 0; k < 3; k++) {
          out[o + k] = Math.round(out[o + k] * keep)
        }
        continue
      }
      for (let k = 0; k < 3; k++) {
        const c = bilerp(src[i00 + k], src[i01 + k], src[i10 + k], src[i11 + k], fx, fy)
        const b = out[o + k]
        out[o + k] = Math.round(b + a * (c - (b * c) / 255))
      }
    }
  }
}

function bilerp(a: number, b: number, c: number, d: number, fx: number, fy: number): number {
  const top = a * (1 - fx) + b * fx
  const bottom = c * (1 - fx) + d * fx
  return top * (1 - fy) + bottom * fy
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

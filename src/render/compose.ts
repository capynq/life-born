import type { Bloom } from './bloom'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'

export function composeRGBA(fb: Framebuffer, bloom: Bloom | null, scale: number): Uint8Array {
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

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

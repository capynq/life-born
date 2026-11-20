import { bayer, ditherPick } from './dither'
import type { Framebuffer } from './framebuffer'
import type { Look } from './planetGeometry'

const BAND_PHASE = 0

export function put(fb: Framebuffer, x: number, y: number, index: number, alpha: number): void {
  if (alpha >= 1 || alpha > bayer(Math.floor(x), Math.floor(y))) {
    fb.set(x, y, index)
  }
}

export function ring(fb: Framebuffer, cx: number, cy: number, rInner: number, rOuter: number, index: number, density: number): void {
  if (density <= 0 || rOuter <= 0) {
    return
  }
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const reach = Math.ceil(rOuter)
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - ccy
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < rInner || d > rOuter) {
        continue
      }
      if (density > bayer(px, py)) {
        fb.pixels[py * fb.width + px] = index
      }
    }
  }
}

export function disc(
  fb: Framebuffer,
  sx: number,
  sy: number,
  r: number,
  indexA: number,
  indexB: number,
  t: number,
  alpha: number,
): void {
  const ccx = Math.round(sx)
  const ccy = Math.round(sy)
  const reach = Math.ceil(r)
  const rr = r * r
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      const dy = py - ccy
      if (dx * dx + dy * dy > rr) {
        continue
      }
      if (alpha >= 1 || alpha > bayer(px, py)) {
        fb.set(px, py, ditherPick(indexA, indexB, t, px, py))
      }
    }
  }
}

export function drawBands(fb: Framebuffer, sx: number, sy: number, r: number, look: Look, alpha: number): void {
  const ccx = Math.round(sx)
  const ccy = Math.round(sy)
  const reach = Math.ceil(r)
  const rr = r * r
  for (let py = Math.max(0, ccy - reach); py <= Math.min(fb.height - 1, ccy + reach); py++) {
    const dy = py - ccy
    for (let px = Math.max(0, ccx - reach); px <= Math.min(fb.width - 1, ccx + reach); px++) {
      const dx = px - ccx
      if (dx * dx + dy * dy > rr) {
        continue
      }
      if (alpha < 1 && alpha <= bayer(px, py)) {
        continue
      }
      fb.pixels[py * fb.width + px] = (dy - BAND_PHASE) & 1 ? look.shade : look.lit
    }
  }
}

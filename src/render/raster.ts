import { bayer, ditherPick, rampIndex } from './dither'
import type { Framebuffer } from './framebuffer'

export function fillRect(fb: Framebuffer, x: number, y: number, w: number, h: number, index: number): void {
  const x0 = Math.max(0, Math.round(x))
  const y0 = Math.max(0, Math.round(y))
  const x1 = Math.min(fb.width, Math.round(x) + Math.round(w))
  const y1 = Math.min(fb.height, Math.round(y) + Math.round(h))
  if (x1 <= x0) {
    return
  }
  for (let py = y0; py < y1; py++) {
    fb.pixels.fill(index, py * fb.width + x0, py * fb.width + x1)
  }
}

export function line(fb: Framebuffer, x0: number, y0: number, x1: number, y1: number, index: number): void {
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  let err = dx + dy
  for (;;) {
    fb.set(x, y, index)
    if (x === tx && y === ty) {
      break
    }
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
}

export function fillCircle(fb: Framebuffer, cx: number, cy: number, r: number, index: number): void {
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  if (r < 0.75) {
    fb.set(ccx, ccy, index)
    return
  }
  const reach = Math.ceil(r)
  const rr = r * r
  const top = Math.max(0, ccy - reach)
  const bottom = Math.min(fb.height - 1, ccy + reach)
  for (let py = top; py <= bottom; py++) {
    const dy = py - ccy
    const q = rr - dy * dy
    if (q < 0) {
      continue
    }
    const span = Math.floor(Math.sqrt(q))
    const x0 = Math.max(0, ccx - span)
    const x1 = Math.min(fb.width - 1, ccx + span)
    if (x1 < x0) {
      continue
    }
    fb.pixels.fill(index, py * fb.width + x0, py * fb.width + x1 + 1)
  }
}

export function circle(fb: Framebuffer, cx: number, cy: number, r: number, index: number): void {
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const radius = Math.round(r)
  if (radius <= 0) {
    fb.set(ccx, ccy, index)
    return
  }
  let x = radius
  let y = 0
  let err = 1 - radius
  while (x >= y) {
    fb.set(ccx + x, ccy + y, index)
    fb.set(ccx - x, ccy + y, index)
    fb.set(ccx + x, ccy - y, index)
    fb.set(ccx - x, ccy - y, index)
    fb.set(ccx + y, ccy + x, index)
    fb.set(ccx - y, ccy + x, index)
    fb.set(ccx + y, ccy - x, index)
    fb.set(ccx - y, ccy - x, index)
    y++
    if (err <= 0) {
      err += 2 * y + 1
    } else {
      x--
      err += 2 * (y - x) + 1
    }
  }
}

export function ring(
  fb: Framebuffer,
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  index: number,
  density = 1,
): void {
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

export function ditherCircle(
  fb: Framebuffer,
  cx: number,
  cy: number,
  r: number,
  indexA: number,
  indexB: number,
  t: number,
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
      if (dx * dx + dy * dy <= rr) {
        fb.pixels[py * fb.width + px] = ditherPick(indexA, indexB, t, px, py)
      }
    }
  }
}

export function rampCircle(fb: Framebuffer, cx: number, cy: number, r: number, ramp: readonly number[], t: number, dim = 1): void {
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
      if (dx * dx + dy * dy <= rr && (dim >= 1 || dim > bayer(px, py))) {
        fb.pixels[py * fb.width + px] = rampIndex(ramp, t, px, py)
      }
    }
  }
}

export function emitDisc(fb: Framebuffer, cx: number, cy: number, r: number, index: number, strength: number): void {
  if (r <= 0) {
    return
  }
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const reach = Math.ceil(r)
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - ccy
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= r) {
        continue
      }
      const f = 1 - d / r
      fb.emit(px, py, index, strength * f * f)
    }
  }
}

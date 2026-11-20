import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'

function blockSolidAround(pixels: Uint8Array, w: number, bx: number, by: number, x: number, y: number, index: number): boolean {
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const px = bx + i
      const py = by + j
      if (px === x && py === y) {
        continue
      }
      if (pixels[py * w + px] !== index) {
        return false
      }
    }
  }
  return true
}

function completesBlock(pixels: Uint8Array, w: number, h: number, x: number, y: number, index: number): boolean {
  for (let oy = -1; oy <= 0; oy++) {
    for (let ox = -1; ox <= 0; ox++) {
      const bx = x + ox
      const by = y + oy
      if (bx < 0 || by < 0 || bx + 1 >= w || by + 1 >= h) {
        continue
      }
      if (blockSolidAround(pixels, w, bx, by, x, y, index)) {
        return true
      }
    }
  }
  return false
}

export function plotLine(
  fb: Framebuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  index: number,
  fade: number,
): number {
  let written = 0
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  const w = fb.width
  const h = fb.height
  const pixels = fb.pixels
  let err = dx + dy
  for (;;) {
    if (x >= 0 && y >= 0 && x < w && y < h && (fade >= 1 || fade > bayer(x, y))) {
      if (!completesBlock(pixels, w, h, x, y, index)) {
        pixels[y * w + x] = index
        written++
      }
    }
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
  return written
}

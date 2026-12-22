import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'

let pixels = new Uint8Array(0)
let glow = new Float32Array(0)

/* Draws into the box of `reach` px round (cx, cy) and lets only `share` of its pixels through, by the Bayer grid: how a sprite that has no alpha of its own fades in or dissolves into another. */
export function drawShared(fb: Framebuffer, cx: number, cy: number, reach: number, share: number, draw: () => void): void {
  if (share >= 1) {
    draw()
    return
  }
  const x0 = Math.max(0, Math.floor(cx - reach))
  const y0 = Math.max(0, Math.floor(cy - reach))
  const x1 = Math.min(fb.width, Math.ceil(cx + reach) + 1)
  const y1 = Math.min(fb.height, Math.ceil(cy + reach) + 1)
  const w = x1 - x0
  if (share <= 0 || w <= 0 || y1 <= y0) {
    return
  }
  const size = w * (y1 - y0)
  if (pixels.length < size) {
    pixels = new Uint8Array(size)
    glow = new Float32Array(size * 3)
  }
  for (let y = y0; y < y1; y++) {
    const from = y * fb.width + x0
    pixels.set(fb.pixels.subarray(from, from + w), (y - y0) * w)
    glow.set(fb.emissive.subarray(from * 3, (from + w) * 3), (y - y0) * w * 3)
  }
  draw()
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (share > bayer(x, y)) {
        continue
      }
      const o = y * fb.width + x
      const k = (y - y0) * w + x - x0
      fb.pixels[o] = pixels[k]
      fb.emissive[o * 3] = glow[k * 3]
      fb.emissive[o * 3 + 1] = glow[k * 3 + 1]
      fb.emissive[o * 3 + 2] = glow[k * 3 + 2]
    }
  }
}

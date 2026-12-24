import type { Framebuffer } from '../framebuffer'
import type { Clip } from '../ships/shipSprite'
import type { StationPen } from './stationPen'

/* Puts a kept picture of a station, a depot or a rig (LB-143) with its middle at (x, y), off every pixel `clip` keeps clear, its lamps glowing by `glow`. Returns the pixels written. */
export function putPicture(fb: Framebuffer, pen: StationPen, x: number, y: number, glow: number, clip: Clip): number {
  const { side, ink } = pen
  const ox = Math.floor(x) - pen.half
  const oy = Math.floor(y) - pen.half
  if (ox >= fb.width || oy >= fb.height || ox + side <= 0 || oy + side <= 0) {
    return 0
  }
  let n = 0
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const v = ink[j * side + i]
      if (v >= 0 && !clip(ox + i, oy + j)) {
        fb.set(ox + i, oy + j, v)
        n++
      }
    }
  }
  for (const k of pen.lamps) {
    const px = ox + (k % side)
    const py = oy + Math.floor(k / side)
    if (!clip(px, py)) {
      fb.emit(px, py, ink[k], glow)
    }
  }
  return n
}

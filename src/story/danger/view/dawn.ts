import { BAYER, clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { DAWN } from '../danger.constants'

const N = DAWN.steps + 1
/* What the light of a rock makes of a colour, step by step: red gains, blue sinks. */
const red = new Uint32Array(N * 256)
const green = new Uint32Array(N * 256)
const blue = new Uint32Array(N * 256)
for (let q = 0; q < N; q++) {
  const a = q / DAWN.steps
  for (let v = 0; v < 256; v++) {
    red[q * 256 + v] = clamp(v * (1 + 0.12 * a) + (255 - v) * 0.3 * a, 0, 255)
    green[q * 256 + v] = clamp(v * (1 - 0.16 * a) + (255 - v) * 0.09 * a, 0, 255)
    blue[q * 256 + v] = clamp(v * (1 - 0.52 * a), 0, 255)
  }
}
const across = new Float32Array(4096)

/* A second dawn: all the picture lit warm, most on the side where the rock is, in dithered steps. `much` 0 to 1. */
export function paintDawn(p: Screen, here: Here, at: { x: number; y: number }, much: number): void {
  if (much < 0.02) {
    return
  }
  const { w, h, px32 } = p
  const x = here.x(at.x)
  const y = here.flat(at.y)
  const most = DAWN.steps * much
  for (let i = 0; i < w; i++) {
    across[i] = most * (1 - 0.62 * Math.min(1, Math.abs(i - x) / (w * 0.75)))
  }
  for (let j = 0; j < h; j++) {
    const down = most * 0.2 * Math.min(1, Math.abs(j - y) / h)
    const b = (j & 3) * 4
    for (let i = 0, o = j * w; i < w; i++, o++) {
      const q = (across[i] - down + BAYER[b + (i & 3)]) | 0
      if (q > 0) {
        const c = px32[o]
        const k = Math.min(q, DAWN.steps) << 8
        px32[o] = 0xff000000 | (blue[k + ((c >>> 16) & 255)] << 16) | (green[k + ((c >>> 8) & 255)] << 8) | red[k + (c & 255)]
      }
    }
  }
}

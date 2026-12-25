import { BAYER, clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Lamp } from '../../station/look/lights'
import { ORE } from '../belt.constants'
import type { Relief } from './relief'

/* A lamp close to a rock that stands upright in its own measure: what leans toward it takes its light, in dithered steps. */
export function lampOn(s: Screen, m: Relief, X: number, Y: number, hue: RGB, l: Lamp): void {
  const { cells, w: W, h: H } = m
  const { px } = s
  const [lx, ly] = [Math.floor(l.x), Math.floor(l.y)]
  const [left, top] = [W >> 1, H >> 1]
  for (let y = Math.max(-top, ly - l.r, -Y); y <= Math.min(H - 1 - top, ly + l.r, s.h - 1 - Y); y++) {
    const dy = y - ly
    const half = Math.floor(Math.sqrt(l.r * l.r - dy * dy))
    for (let x = Math.max(-left, lx - half, -X); x <= Math.min(W - 1 - left, lx + half, s.w - 1 - X); x++) {
      const k = ((y + top) * W + x + left) * 4
      const stone = cells[k + 3]
      if (stone === 0) {
        continue
      }
      const dx = x - lx
      const d = Math.sqrt(dx * dx + dy * dy)
      const toward = (-dx * cells[k] - dy * cells[k + 1] + l.z * cells[k + 2]) / (127 * Math.sqrt(d * d + l.z * l.z))
      const fall = 1 - d / l.r
      const q = Math.floor(clamp(toward * 1.2) * fall * Math.sqrt(fall) * l.a * 8 + BAYER[(y & 3) * 4 + (x & 3)] * 0.9) / 8
      if (q <= 0) {
        continue
      }
      const ink = stone > 0 ? hue : ORE.light
      const a = (q * Math.abs(stone)) / 25500
      const t = ((Y + y) * s.w + X + x) * 4
      px[t] += ink[0] * l.c[0] * a
      px[t + 1] += ink[1] * l.c[1] * a
      px[t + 2] += ink[2] * l.c[2] * a
    }
  }
}

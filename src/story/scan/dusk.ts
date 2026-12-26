import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { DUSK } from './scan.constants'

const STEP = 64
const FULL = 256

/* The world grows darker round a place, for a moment in which only that place counts. `k` 0 to 1. */
export function paintDusk(p: Screen, x: number, y: number, k: number): void {
  const { from, to, deep } = DUSK
  const last = Math.ceil((to * to) / STEP)
  const keep = Int32Array.from({ length: last + 1 }, (_, q) => Math.round(FULL * (1 - deep * k * smooth(from, to, Math.sqrt(q * STEP)))))
  const { px32, fine } = p
  const [w, h] = [p.w * fine, p.h * fine]
  const step = STEP * fine * fine
  for (let j = 0; j < h; j++) {
    const dy = (j - y * fine) ** 2 * 1.6
    for (let i = 0; i < w; i++) {
      const q = ((i - x * fine) * (i - x * fine) + dy) / step
      const m = keep[q > last ? last : q | 0]
      const v = px32[j * w + i]
      px32[j * w + i] = 0xff000000 | ((((v & 0xff00ff) * m) >>> 8) & 0xff00ff) | ((((v & 0x00ff00) * m) >>> 8) & 0x00ff00)
    }
  }
}

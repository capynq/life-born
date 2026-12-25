import { bayer, hash } from '../base/math'
import type { Screen } from '../base/screen'
import { SILL } from './dash.constants'
import { HAZE, HAZE_INK } from './narrow.constants'

/* His breath on the inside of her window, up from the sill: it spreads as he breathes out and shrinks again. `seen` thins it as it lies. */
export function paintHaze(p: Screen, much: number, out: number, seen = 1): void {
  if (much < 0.05 || seen <= 0) {
    return
  }
  const grow = (0.45 + 0.55 * much) * (0.78 + 0.22 * out)
  const cx = p.w >> 1
  const foot = p.h - SILL.high
  const w = Math.min(cx, HAZE.w * grow)
  const h = HAZE.h * grow
  for (let j = 0; j < h; j++) {
    for (let i = Math.ceil(-w); i < w; i++) {
      const d = (i / w) ** 2 + (j / h) ** 2 + (hash((i >> 2) * 131 + (j >> 2) * 7, 94) - 0.5) * HAZE.rough
      if ((1 - d) * 0.9 > bayer(cx + i, foot - j)) {
        p.set(cx + i, foot - j, HAZE_INK[0], HAZE_INK[1], HAZE_INK[2], HAZE.a * seen * (1 - d * 0.6))
      }
    }
  }
}

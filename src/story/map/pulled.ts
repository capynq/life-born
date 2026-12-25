import { clamp, mix, smooth } from '../base/math'
import { Screen } from '../base/screen'
import { GROUND } from './map.constants'

const BLACK = 0xff000000

/* The ground one stands on, or the cabin, as it was when one looked up: it draws together to a round world, and to a point of light. */
export class Pulled {
  private readonly sheet = new Screen()

  take(s: Screen): void {
    this.sheet.size(s.w, s.h, false)
    this.sheet.px32.set(s.px32)
  }

  paint(s: Screen, out: number, x: number, y: number): void {
    const { sheet } = this
    const f = clamp(out / GROUND.gone)
    if (f >= 1 || sheet.w !== s.w || sheet.h !== s.h) {
      return
    }
    const whole = Math.hypot(s.w, s.h) / 2 + 2
    const r = whole * Math.pow(3 / whole, smooth(0, 1, f))
    /* The round soon holds only what the picture has: beyond its edge there is nothing to show. */
    const scale = r / mix(whole, Math.min(s.w, s.h) / 2, smooth(0, GROUND.round, f))
    const cx = mix(s.w / 2, x, f)
    const cy = mix(s.h / 2, y, f)
    const left = Math.max(0, Math.ceil(cx - r))
    const right = Math.min(s.w - 1, Math.floor(cx + r))
    const end = Math.min(s.h - 1, Math.floor(cy + r))
    for (let j = Math.max(0, Math.ceil(cy - r)); j <= end; j++) {
      const b = clamp(Math.floor((j - cy) / scale + s.h / 2), 0, s.h - 1) * s.w
      for (let i = left; i <= right; i++) {
        const d = (i - cx) * (i - cx) + (j - cy) * (j - cy)
        if (d < r * r) {
          const c = sheet.px32[b + clamp(Math.floor((i - cx) / scale + s.w / 2), 0, s.w - 1)]
          s.px32[j * s.w + i] = f > 0.02 && d > r * r * GROUND.edge * GROUND.edge ? (((c >>> 1) & 0x7f7f7f) | BLACK) >>> 0 : c
        }
      }
    }
  }
}

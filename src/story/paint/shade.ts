import { smooth, TAU } from '../base/math'
import type { Screen } from '../base/screen'

const LOOKS = 16
const BRIGHT = 150

/* How bright it is about her, taken in slowly: on bright gas she wears a dark edge. */
export class Shade {
  x = 0

  step(s: Screen, x: number, y: number, len: number): number {
    let bright = 0
    for (let k = 0; k < LOOKS; k++) {
      const a = (k / 8) * TAU
      const out = len * (k < 8 ? 0.7 : 1.1)
      const i = Math.round(x + Math.cos(a) * out)
      const j = Math.round(y + Math.sin(a) * out)
      if (i >= 0 && j >= 0 && i < s.w && j < s.h && s.px[(j * s.w + i) * 4] > BRIGHT) {
        bright += 1 / LOOKS
      }
    }
    this.x += (smooth(0.1, 0.4, bright) - this.x) * 0.12
    return this.x
  }
}

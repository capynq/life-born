import { bayer } from '../../base/math'
import type { Screen } from '../../base/screen'

const DARK = 0xff0a0708

/* The dark of a doorway, grain by grain. */
export function paintDark(p: Screen, dark: number): void {
  for (let j = 0; j < p.h; j++) {
    for (let i = 0; i < p.w; i++) {
      if (bayer(i, j) < dark) {
        p.px32[j * p.w + i] = DARK
      }
    }
  }
}

import type { Screen } from '../../../base/screen'
import { COLD } from './starless.constants'

/* What is left to see when the sun is out: everything drawn so far, in the light of the stars alone. `much` is 0 by day to 1. */
export function paintStarless(p: Screen, much: number): void {
  const { px32 } = p
  const [r, g, b] = COLD.map((c) => Math.round(256 * (1 + (c - 1) * much)))
  for (let i = 0; i < px32.length; i++) {
    const c = px32[i]
    px32[i] = (0xff000000 | ((((c >>> 16) & 255) * b >> 8) << 16) | ((((c >>> 8) & 255) * g >> 8) << 8) | ((c & 255) * r >> 8)) >>> 0
  }
}

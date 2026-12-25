import type { Screen } from '../../base/screen'

const COLUMNS = new Uint16Array(8192)

/* The sheet `from`, whose first column and row stand at `u` and `v` left of and over the picture's corner, `z` times as large in whole cells. */
export function enlarge(s: Screen, from: Screen, u: number, v: number, z: number): void {
  const { w, h } = s
  for (let i = 0; i < w; i++) {
    COLUMNS[i] = Math.min(from.w - 1, Math.floor(u + (i + 0.01) / z))
  }
  let last = -1
  for (let j = 0; j < h; j++) {
    const row = Math.min(from.h - 1, Math.floor(v + (j + 0.01) / z))
    const at = j * w
    if (row === last) {
      s.px32.copyWithin(at, at - w, at)
      continue
    }
    last = row
    const o = row * from.w
    for (let i = 0; i < w; i++) {
      s.px32[at + i] = from.px32[o + COLUMNS[i]]
    }
  }
}

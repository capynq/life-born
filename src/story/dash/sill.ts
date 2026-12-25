import { bayer, clamp, hash } from '../base/math'
import type { Screen } from '../base/screen'
import { METAL, RIVETS, RUST, SCREWS, SILL } from './dash.constants'

/* Half the sill's width in a row. */
export const halfAt = (j: number): number => Math.floor(73 + Math.min(9, j * 0.9) + (j > 9 ? (j - 9) * 0.25 : 0))

/* The metal itself, painted once; one part of it was mended with a rusty plate. */
export function paintSill(p: Screen, cx: number): void {
  for (let j = 0; j < SILL.high; j++) {
    const half = halfAt(j)
    for (let i = -half; i <= half; i++) {
      const e = half - Math.abs(i)
      const patch = i > 36 && i < 72 && j > 2 && j < 33
      const grain = hash((i >> 1) * 31 + (j >> 1) * 517, 5) * 0.5 + bayer(i + 200, j) * 0.5
      const tone = j === 0 ? 5 : e < 1 ? 1 : j === 1 ? 4 : clamp(3 - j * 0.055 - (e < 3 ? 0.8 : 0) + grain * 0.7 - 0.2, 1, 4)
      p.ink(cx + i, j, patch ? RUST[clamp(Math.floor(tone) - 1, 0, 3)] : METAL[Math.floor(tone)])
      if (patch && (i === 37 || i === 71 || j === 3 || j === 32)) {
        p.ink(cx + i, j, j === 3 ? RUST[3] : METAL[0], 0.6)
      }
    }
  }
  for (const [i, j] of SCREWS) {
    p.ink(cx + i, j, METAL[5])
    p.ink(cx + i, j + 1, METAL[0])
  }
  for (const [i, j] of RIVETS) {
    p.ink(cx + i, j, RUST[3])
    p.ink(cx + i, j + 1, RUST[0])
  }
}

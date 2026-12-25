import { bayer, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Sheet } from '../../globes/globeClient'
import { LIGHT } from '../../globes/globes.constants'

/* Light laid over the dark, as the flight lays it. */
const SHARE = 205 / 256

const lit = (under: number, c: number): number => 255 - (255 - under) * (1 - (c / 255) * SHARE)

/* Which column of the picture each column of the page shows, -1 for none. */
function colsOf(from: number, to: number, at: (i: number) => number, size: number): Int32Array {
  const out = new Int32Array(Math.max(0, to))
  for (let i = from; i < to; i++) {
    const col = at(i)
    out[i] = col < 0 || col >= size ? -1 : col
  }
  return out
}

/* The world she falls to, its middle at a cell of the screen and `r` cells large, however large its picture was made. */
export function paintFace(p: Screen, sheet: Sheet, x: number, y: number, r: number, show: number): void {
  const k = sheet.r / r
  const mid = sheet.size / 2
  const { px, px32, w, h } = p
  const reach = mid / k
  const right = Math.min(w, Math.ceil(x + reach))
  const foot = Math.min(h, Math.ceil(y + reach))
  const left = Math.max(0, Math.floor(x - reach))
  const cols = colsOf(left, right, (i) => Math.floor((i + 0.5 - x) * k + mid), sheet.size)
  for (let j = Math.max(0, Math.floor(y - reach)); j < foot; j++) {
    const row = Math.floor((j + 0.5 - y) * k + mid)
    if (row < 0 || row >= sheet.size) {
      continue
    }
    for (let i = left; i < right; i++) {
      const c = cols[i] < 0 ? 0 : sheet.cells[row * sheet.size + cols[i]]
      if (c === 0 || (show < 1 && bayer(i, j) >= show)) {
        continue
      }
      const o = j * w + i
      if (c >>> 24 === LIGHT) {
        px[o * 4] = lit(px[o * 4], c & 255)
        px[o * 4 + 1] = lit(px[o * 4 + 1], (c >> 8) & 255)
        px[o * 4 + 2] = lit(px[o * 4 + 2], (c >> 16) & 255)
      } else {
        px32[o] = c
      }
    }
  }
}

/* Up to this radius its air is seen whole, and from that one on not at all. */
const AIR = { whole: 210, gone: 330 }

/* Its air, while it is small enough to be seen whole. */
export function paintAir(p: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  if (r < AIR.gone && a > 0) {
    p.glow(x, y, r * 1.32 + 3, c, a * (1 - smooth(AIR.whole, AIR.gone, r)), 6)
  }
}

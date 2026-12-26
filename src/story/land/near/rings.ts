import { TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'

/* Half how thick such a line is. */
const HALF = 0.32
/* Half how wide a spark is, in cells, and the light about it. */
const SPARK = { core: 0.36, far: 1.1, about: 0.5 } as const

export interface Ring {
  x: number
  y: number
  rx: number
  ry: number
  /* So many dashes, how much of each is drawn, and how far they are turned. */
  dashes?: number
  much?: number
  turned?: number
}

/* A thin ring of light, whole or in dashes, as fine as the sheet it is on. */
export function ringOf(p: Screen, { x, y, rx, ry, dashes = 0, much = 1, turned = 0 }: Ring, c: RGB, a: number): void {
  const squash = rx / ry
  p.shed(x - rx - 1, y - ry - 1, x + rx + 1, y + ry + 1, c, (X, Y) => {
    const i = X - x
    const j = (Y - y) * squash
    const off = Math.abs(Math.sqrt(i * i + j * j) - rx)
    if (off > HALF) {
      return 0
    }
    if (dashes === 0) {
      return a
    }
    const k = (((Math.atan2(j, i) - turned) / TAU + 2) * dashes) % 1
    return k < much ? a : 0
  })
}

/* One spark: a cell from afar, from near a round one with a little light about it. */
export function spark(p: Screen, x: number, y: number, c: RGB, a: number): void {
  if (p.fine === 1) {
    p.add(x, y, c[0], c[1], c[2], a)
    return
  }
  p.shed(x - 1, y - 1, x + 1.5, y + 1.5, c, (X, Y) => {
    const d = Math.hypot(X - x, Y - y)
    return d < SPARK.core ? a : a * SPARK.about * Math.max(0, 1 - d / SPARK.far)
  })
}

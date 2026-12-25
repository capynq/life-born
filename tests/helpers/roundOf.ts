import type { Screen } from '../../src/story/base/screen'
import type { Sheet } from '../../src/story/globes/globeClient'

/* A colour nothing else of the game has. */
const INK = 0xffff00ff

/* A world as the globes' worker would send it, all of one colour. */
export function plainSheet(r: number): Sheet {
  const size = 2 * Math.ceil(r) + 8
  const cells = new Uint32Array(size * size)
  for (let k = 0; k < cells.length; k++) {
    const x = (k % size) + 0.5 - size / 2
    const y = Math.floor(k / size) + 0.5 - size / 2
    cells[k] = Math.hypot(x, y) < r ? INK : 0
  }
  return { r, size, made: true, cells }
}

export interface Round {
  x: number
  y: number
  r: number
}

type Spot = readonly [number, number]

function fitted(points: readonly Spot[]): Round {
  const n = points.length
  const mx = points.reduce((a, p) => a + p[0], 0) / n
  const my = points.reduce((a, p) => a + p[1], 0) / n
  let [xx, xy, yy, xz, yz] = [0, 0, 0, 0, 0]
  for (const [px, py] of points) {
    const x = px - mx
    const y = py - my
    const z = x * x + y * y
    xx += x * x
    xy += x * y
    yy += y * y
    xz += x * z
    yz += y * z
  }
  const d = 2 * (xx * yy - xy * xy)
  const x = (xz * yy - yz * xy) / d
  const y = (yz * xx - xz * xy) / d
  return { x: x + mx, y: y + my, r: Math.sqrt(x * x + y * y + (xx + yy) / n) }
}

/* The round of that colour as it is seen on the picture, read from its rim; null when it is not there. What lies over it here and there is left out. */
export function roundOf({ w, h, px }: Screen): Round | null {
  const its = (x: number, y: number): boolean => {
    const o = (y * w + x) * 4
    return px[o] > 90 && px[o + 1] < px[o] * 0.35 && px[o + 2] > px[o] * 0.7
  }
  let rim: Spot[] = []
  for (let y = 0; y < h; y++) {
    let left = 0
    let right = w - 1
    while (left < w && !its(left, y)) {
      left++
    }
    while (right > left && !its(right, y)) {
      right--
    }
    if (left < w && left > 0) {
      rim.push([left, y + 0.5])
    }
    if (right > left && right < w - 1) {
      rim.push([right + 1, y + 0.5])
    }
  }
  if (rim.length < 12) {
    return null
  }
  let round = fitted(rim)
  for (const most of [20, 8, 4, 2, 2, 2]) {
    const { x, y, r } = round
    const near = rim.filter((p) => Math.abs(Math.hypot(p[0] - x, p[1] - y) - r) < most)
    if (near.length < 12) {
      break
    }
    round = fitted(near)
  }
  return round
}

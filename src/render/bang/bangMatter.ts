import { MATTER } from './bang.constants'
import { ECHO } from './bangRoll.constants'
import type { BangRoll } from './bangRoll'

/* Where the universe's own matter is: the bodies of the first frame on a grid that wraps as the box does, as contrast about the mean. The box grows but matter hardly moves in it, so one reading holds for the whole event; each body is read a little ahead along its own drift, which is where the gas gathers. */

export interface MatterFrame {
  count: number
  x: ArrayLike<number>
  y: ArrayLike<number>
  vx: ArrayLike<number>
  vy: ArrayLike<number>
  mass: ArrayLike<number>
  period: number
}

export type MatterMap = Float32Array

const N = MATTER.cells
const wrapCell = (i: number): number => ((i % N) + N) % N
const share = (v: number, period: number): number => {
  const u = v / period
  return (u - Math.floor(u)) * N
}

function blurred(grid: Float32Array): Float32Array {
  const { reach, sigma } = MATTER
  const weights = Array.from({ length: 2 * reach + 1 }, (_, k) => Math.exp(-((k - reach) ** 2) / (2 * sigma * sigma)))
  let from = grid
  for (const across of [true, false]) {
    const to = new Float32Array(N * N)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let sum = 0
        for (let k = -reach; k <= reach; k++) {
          sum += weights[k + reach] * from[across ? y * N + wrapCell(x + k) : wrapCell(y + k) * N + x]
        }
        to[y * N + x] = sum
      }
    }
    from = to
  }
  return from
}

export function matterMap(frame: MatterFrame, aheadS: number = MATTER.aheadS): MatterMap {
  const grid = new Float32Array(N * N)
  for (let i = 0; i < frame.count; i++) {
    const cx = share(frame.x[i] + frame.vx[i] * aheadS, frame.period)
    const cy = share(frame.y[i] + frame.vy[i] * aheadS, frame.period)
    const ix = Math.floor(cx)
    const iy = Math.floor(cy)
    const fx = cx - ix
    const fy = cy - iy
    const m = frame.mass[i]
    grid[wrapCell(iy) * N + wrapCell(ix)] += m * (1 - fx) * (1 - fy)
    grid[wrapCell(iy) * N + wrapCell(ix + 1)] += m * fx * (1 - fy)
    grid[wrapCell(iy + 1) * N + wrapCell(ix)] += m * (1 - fx) * fy
    grid[wrapCell(iy + 1) * N + wrapCell(ix + 1)] += m * fx * fy
  }
  return evened(blurred(grid))
}

function evened(map: Float32Array): MatterMap {
  let sum = 0
  for (const v of map) {
    sum += v
  }
  const mean = sum / map.length
  let square = 0
  for (const v of map) {
    square += (v - mean) ** 2
  }
  const by = square > 0 ? 1 / Math.sqrt(square / map.length) : 0
  return map.map((v) => Math.min(MATTER.most, Math.max(MATTER.least, (v - mean) * by)))
}

/* The rare echo: a faint ring of matter round each of the densest knots, as sound left in the real sky. */
export function withEcho(map: MatterMap, roll: BangRoll): MatterMap {
  if (!roll.rare.has('echo')) {
    return map
  }
  const out = map.slice()
  const radius = ECHO.radius[0] + (ECHO.radius[1] - ECHO.radius[0]) * roll.salts[20]
  for (const at of densest(map)) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const r = boxGap(at % N, Math.floor(at / N), x, y)
        out[y * N + x] += ECHO.gain * Math.exp(-(((r - radius) / ECHO.width) ** 2))
      }
    }
  }
  return out
}

function densest(map: MatterMap): number[] {
  const order = Array.from(map.keys()).sort((a, b) => map[b] - map[a])
  const kept: number[] = []
  for (const at of order) {
    if (kept.length >= ECHO.knots) {
      break
    }
    if (kept.every((k) => boxGap(k % N, Math.floor(k / N), at % N, Math.floor(at / N)) > ECHO.apart)) {
      kept.push(at)
    }
  }
  return kept
}

function boxGap(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx)
  const dy = Math.abs(ay - by)
  return Math.hypot(Math.min(dx, N - dx), Math.min(dy, N - dy)) / N
}

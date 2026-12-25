import { hash, smooth } from '../../base/math'
import type { Relief } from './relief'

/* A flat piece of the ground that does not hold as the rest does: its columns, how the ground stood there, and how thick it is in each. */
export interface Slab {
  x0: number
  x1: number
  was: Float32Array
  deep: Float32Array
  /* It has let go. */
  gone: boolean
}

/* A piece of a relief by itself. */
export type Patch = Pick<Relief, 'cells' | 'w' | 'h' | 'scale'>

export function slabOf(top: (x: number) => number, x0: number, x1: number, deep: number, seed: number): Slab {
  const n = x1 - x0 + 1
  const jag = (k: number, size: number): number => {
    const i = Math.floor(k / size)
    const f = k / size - i
    return hash(i, seed + size) * (1 - f) + hash(i + 1, seed + size) * f - 0.5
  }
  return {
    x0, x1, gone: false,
    was: Float32Array.from({ length: n }, (_, k) => top(x0 + k)),
    deep: Float32Array.from({ length: n }, (_, k) => deep * smooth(0, 0.24, k / (n - 1)) * smooth(1, 0.8, k / (n - 1)) * (1 + jag(k, 9) * 0.5 + jag(k, 4) * 0.22)),
  }
}

const cellOf = ({ w, h, scale }: Relief, x: number, y: number): number => Math.floor((h >> 1) + y * scale) * w + Math.floor((w >> 1) + x * scale)

/* Takes it out of a relief: what is left is raw stone, and the piece itself is given back. */
export function takeSlab(m: Relief, { x0, x1, was, deep }: Slab): Patch {
  const { scale } = m
  const high = Math.min(...was)
  const low = was.reduce((most, y, k) => Math.max(most, y + deep[k]), -Infinity)
  const [w, h] = [Math.ceil((x1 - x0 + 1) * scale) | 1, Math.ceil((low - high + 4) * scale) | 1]
  const cells = new Int8Array(w * h * 4)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + i / scale
      const y = high - 2 + j / scale
      const k = Math.min(was.length - 1, Math.floor(x - x0))
      const o = cellOf(m, x, y)
      const under = y - was[k] - deep[k]
      if (under < 0) {
        cells.set(m.cells.subarray(o * 4, o * 4 + 4), (j * w + i) * 4)
        m.cells[o * 4 + 3] = 0
      } else if (under < 5 && m.cells[o * 4 + 3] !== 0) {
        const f = hash(Math.floor(x / 3) + Math.floor(y / 3) * 57, 12) - 0.5
        m.put(o, f * 1.2, -1.3 + under * 0.24, 74 + Math.round(24 * f))
      }
    }
  }
  return { cells, w, h, scale }
}

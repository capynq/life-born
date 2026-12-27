import { hash, mix } from '../../base/math'
import { CLOUDS } from './paint.constants'

const { w: W, h: H } = CLOUDS
const OCTAVES = [[16, 0.55], [8, 0.3], [4, 0.15]] as const

/* Vapour that closes on itself on both sides, 0 to 1 at every cell. */
export function vapourOf(seed: number): Float32Array {
  const out = new Float32Array(W * H)
  for (const [step, much] of OCTAVES) {
    const [cols, rows] = [W / step, H / step]
    const at = (i: number, j: number): number => hash((j % rows) * cols + (i % cols) + step * 1009, seed)
    for (let o = 0; o < out.length; o++) {
      const x = (o % W) / step
      const y = Math.floor(o / W) / step
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const u = (x - i) ** 2 * (3 - 2 * (x - i))
      const v = (y - j) ** 2 * (3 - 2 * (y - j))
      out[o] += much * mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v)
    }
  }
  return out
}

/* How thick it is at any place, between its cells too. */
export function thickAt(all: Float32Array, x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = x - i
  const v = y - j
  const a = (j & (H - 1)) * W
  const b = ((j + 1) & (H - 1)) * W
  const c = i & (W - 1)
  const d = (i + 1) & (W - 1)
  return (all[a + c] * (1 - u) + all[a + d] * u) * (1 - v) + (all[b + c] * (1 - u) + all[b + d] * u) * v
}

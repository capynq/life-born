import type { Plate } from '../bake/plate'
import { TONES } from '../light/lut'
import { hash32 } from '../../../sim/rng'

/* The shadows of clouds over the land: one square of them that joins on to itself, blown along whole pixels at a time. */
const SIDE_BITS = 9
export const SIDE = 1 << SIDE_BITS
const MASK = SIDE - 1
const CELLS = [4, 8, 16, 32] as const
const WEIGHT = [0.4, 0.32, 0.18, 0.1] as const
/* City pixels a second. */
const BLOWN_X = 5
const BLOWN_Y = 1.5

/* How thick the cloud is over each point, 0 to 255, as often one value as another, so a share of the sky is a threshold. */
export function makeClouds(): Uint8Array {
  const raw = new Float32Array(SIDE * SIDE)
  CELLS.forEach((cells, k) => {
    const size = SIDE / cells
    const at = (i: number, j: number): number => (hash32(0x636c6f75 + k, (j % cells) * cells + (i % cells)) & 65535) / 65535
    for (let y = 0; y < SIDE; y++) {
      /* Clouds lie wider than they are deep: the land is seen aslant. */
      const v = (y * 1.0) / size
      const j = Math.floor(v)
      const fy = (v - j) * (v - j) * (3 - 2 * (v - j))
      for (let x = 0; x < SIDE; x++) {
        const u = x / size
        const i = Math.floor(u)
        const fx = (u - i) * (u - i) * (3 - 2 * (u - i))
        const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
        const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
        raw[y * SIDE + x] += (top + (low - top) * fy) * WEIGHT[k]
      }
    }
  })
  const order = Uint32Array.from(raw, (_, k) => k).sort((a, b) => raw[a] - raw[b])
  const field = new Uint8Array(raw.length)
  for (let k = 0; k < order.length; k++) {
    field[order[k]] = Math.floor((k / order.length) * 256)
  }
  return field
}

/* Turns tones into colours, darker where a cloud stands between the star and the land. `share` of the sky is clouded, by the shape `field` (none yet: a clear sky); `time` in seconds. */
export function shadeClouds(plate: Plate, time: number, share: number, field: Uint8Array | null, out: Uint32Array): void {
  const { tones, lut } = plate
  const { w, h } = plate.frame
  if (field === null || share <= 0.01) {
    for (let o = 0; o < tones.length; o++) {
      out[o] = lut[tones[o]]
    }
    return
  }
  const least = 256 * (1 - share)
  const sx = Math.floor(time * -BLOWN_X)
  const sy = Math.floor(time * -BLOWN_Y)
  for (let y = 0, o = 0; y < h; y++) {
    const row = (((y * 2 + sy) & MASK) << SIDE_BITS) >>> 0
    for (let x = 0; x < w; x++, o++) {
      out[o] = lut[tones[o] + (field[row + ((x + sx) & MASK)] >= least ? TONES : 0)]
    }
  }
}

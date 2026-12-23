import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'
import { emitDisc } from './raster'
import { HALO_TABLE_PX } from './star.constants'

const tables = new Map<number, Float32Array>()

/* The fall of a halo's light over its square, for reaches in half pixels. */
function tableOf(halves: number): Float32Array {
  let table = tables.get(halves)
  if (table === undefined) {
    const r = halves / 2
    const reach = Math.ceil(r)
    const n = 2 * reach + 1
    table = Float32Array.from({ length: n * n }, (_, k) => Math.max(0, 1 - Math.hypot((k % n) - reach, Math.floor(k / n) - reach) / r) ** 2)
    tables.set(halves, table)
  }
  return table
}

/* emitDisc without a square root per pixel. */
export function emitHalo(fb: Framebuffer, sx: number, sy: number, r: number, ink: number, strength: number): void {
  if (r > HALO_TABLE_PX) {
    emitDisc(fb, sx, sy, r, ink, strength)
    return
  }
  const halves = Math.max(1, Math.round(r * 2))
  const table = tableOf(halves)
  const reach = Math.ceil(halves / 2)
  const n = 2 * reach + 1
  const left = Math.round(sx) - reach
  const top = Math.round(sy) - reach
  const red = (PALETTE_RGB[ink * 3] / 255) * strength
  const green = (PALETTE_RGB[ink * 3 + 1] / 255) * strength
  const blue = (PALETTE_RGB[ink * 3 + 2] / 255) * strength
  const x0 = Math.max(0, -left)
  const x1 = Math.min(n, fb.width - left)
  const { emissive, width } = fb
  for (let y = Math.max(0, -top); y < Math.min(n, fb.height - top); y++) {
    let o = ((top + y) * width + left + x0) * 3
    for (let k = y * n + x0; k < y * n + x1; k++, o += 3) {
      const f = table[k]
      if (f > 0) {
        emissive[o] += red * f
        emissive[o + 1] += green * f
        emissive[o + 2] += blue * f
      }
    }
  }
}

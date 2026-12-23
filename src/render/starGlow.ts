import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'
import { emitDisc } from './raster'
import { HALO_TABLE_PX } from './star.constants'

interface Halo {
  table: Float32Array
  /* The first and past-the-last lit column of each row of the square. */
  from: Uint8Array
  to: Uint8Array
}

const tables = new Map<number, Halo>()

/* The fall of a halo's light over its square, for reaches in half pixels. */
function tableOf(halves: number): Halo {
  let halo = tables.get(halves)
  if (halo === undefined) {
    const r = halves / 2
    const reach = Math.ceil(r)
    const n = 2 * reach + 1
    const table = Float32Array.from({ length: n * n }, (_, k) => Math.max(0, 1 - Math.hypot((k % n) - reach, Math.floor(k / n) - reach) / r) ** 2)
    const from = new Uint8Array(n)
    const to = new Uint8Array(n)
    for (let y = 0; y < n; y++) {
      const row = table.subarray(y * n, (y + 1) * n)
      const first = row.findIndex((f) => f > 0)
      from[y] = Math.max(0, first)
      to[y] = first < 0 ? 0 : n - first
    }
    halo = { table, from, to }
    tables.set(halves, halo)
  }
  return halo
}

/* emitDisc without a square root per pixel. */
export function emitHalo(fb: Framebuffer, sx: number, sy: number, r: number, ink: number, strength: number): void {
  if (r > HALO_TABLE_PX) {
    emitDisc(fb, sx, sy, r, ink, strength)
    return
  }
  const halves = Math.max(1, Math.round(r * 2))
  const { table, from, to } = tableOf(halves)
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
    const start = Math.max(x0, from[y])
    const end = y * n + Math.min(x1, to[y])
    let o = ((top + y) * width + left + start) * 3
    for (let k = y * n + start; k < end; k++, o += 3) {
      const f = table[k]
      emissive[o] += red * f
      emissive[o + 1] += green * f
      emissive[o + 2] += blue * f
    }
  }
}

import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB, PALETTE_SIZE } from './palette'

/* The civilisations view (LB-124): every art pixel steps down to the art colour nearest a third of its light, so stars, dust and glows sink while the civ inks (past PALETTE_SIZE) stay. The bloom and the soft cloud layer are dimmed by the same share where they are drawn. */
export const CIV_VIEW_DIM = 0.32

function dimTable(): Uint8Array {
  const table = new Uint8Array(PALETTE_SIZE)
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const r = PALETTE_RGB[i * 3] * CIV_VIEW_DIM
    const g = PALETTE_RGB[i * 3 + 1] * CIV_VIEW_DIM
    const b = PALETTE_RGB[i * 3 + 2] * CIV_VIEW_DIM
    let best = 0
    let bestD = Infinity
    for (let j = 0; j < PALETTE_SIZE; j++) {
      const dr = PALETTE_RGB[j * 3] - r
      const dg = PALETTE_RGB[j * 3 + 1] - g
      const db = PALETTE_RGB[j * 3 + 2] - b
      const d = dr * dr + dg * dg + db * db
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    table[i] = best
  }
  return table
}

const DIM = dimTable()

export function dimArt(fb: Framebuffer): void {
  const pixels = fb.pixels
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i]
    if (p < PALETTE_SIZE) {
      pixels[i] = DIM[p]
    }
  }
}

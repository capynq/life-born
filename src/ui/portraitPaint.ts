import type { Framebuffer } from '../render/framebuffer'
import { PALETTE_RGB } from '../render/palette'

/* What a sheet is cleared to: no ink of the palette. */
export const CLEAR = 255

/* The helpers the card's body portraits paint with (starFace, swarmPortrait): alpha-over into RGBA, and a sheet of palette inks laid over it. */
export function put(px: Uint8ClampedArray, i: number, rgb: readonly number[], alpha: number): void {
  const a = Math.min(1, Math.max(0, alpha))
  const prior = px[i + 3] / 255
  const out = a + prior * (1 - a)
  if (out <= 0) {
    return
  }
  for (let c = 0; c < 3; c++) {
    px[i + c] = Math.round((rgb[c] * a + px[i + c] * prior * (1 - a)) / out)
  }
  px[i + 3] = Math.round(out * 255)
}

export function paletteRgb(index: number): readonly number[] {
  return [PALETTE_RGB[index * 3], PALETTE_RGB[index * 3 + 1], PALETTE_RGB[index * 3 + 2]]
}

export function lay(fb: Framebuffer, px: Uint8ClampedArray): void {
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] !== CLEAR) {
      put(px, i * 4, paletteRgb(fb.pixels[i]), 1)
    }
  }
}

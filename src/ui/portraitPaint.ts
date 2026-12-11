import { PALETTE_RGB } from '../render/palette'

/* The pixel helpers the card's body portraits paint with (starPortrait, swarmPortrait): a 4 x 4 Bayer threshold, a pixel hash, alpha-over into RGBA, and a palette ramp read at a level with dither. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export function bayer(x: number, y: number): number {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
}

export function speckle(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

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

export function rampColour(ramp: readonly number[], level: number, x: number, y: number): readonly number[] {
  const last = ramp.length - 1
  const s = Math.min(1, Math.max(0, level)) * last
  const i = Math.floor(s)
  return paletteRgb(i >= last ? ramp[last] : s - i > bayer(x, y) ? ramp[i + 1] : ramp[i])
}

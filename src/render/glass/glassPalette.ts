import { CIV_HUES, HUE_DEG, hex } from '../civInk'
import { WORLD_INK_BASE, WORLD_INK_HEX } from '../worldInk'
import { GLASS_LUMA, GLASS_SATURATION } from './glassPalette.constants'

/* The inks of the glass itself (LB-133): four deep steps per hue, each step of the same brightness in every hue, so panes of different peoples side by side read as one dark mosaic. They sit after the world inks, so the colour searches over PALETTE_SIZE never pick them. */
export const GLASS_BASE = WORLD_INK_BASE + WORLD_INK_HEX.length

export const lumaOf = (r: number, g: number, b: number): number => 0.3 * r + 0.55 * g + 0.15 * b

const channelsOf = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

function atLuma(hue: number, saturation: number, luma: number): string {
  let low = 0
  let high = 1
  for (let k = 0; k < 16; k++) {
    const l = (low + high) / 2
    if (lumaOf(...channelsOf(hex(hue, saturation, l))) < luma) {
      low = l
    } else {
      high = l
    }
  }
  return hex(hue, saturation, high)
}

export const GLASS_HEX: readonly string[] = Array.from({ length: CIV_HUES }, (_, k) => GLASS_LUMA.map((luma, step) => atLuma(HUE_DEG[k] / 360, GLASS_SATURATION[step], luma))).flat()

export const paneInk = (hue: number, step: number): number => GLASS_BASE + hue * GLASS_LUMA.length + step

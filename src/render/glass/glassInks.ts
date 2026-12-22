import { edgeInk, fillInk, lineInk, shadeInk, tintInk, washInk } from '../civInk'
import { PALETTE_RGB, PALETTE_SIZE } from '../palette'
import { GLASS_STEPS } from './glass.constants'
import { lumaOf, paneInk } from './glassPalette'
import { GLASS_LUMA } from './glassPalette.constants'

/* A people's inks on the glass: its hue, and its tone (HueBook's pattern) where two peoples of one galaxy share a hue: deep glass, lighter glass, and each of the two in a frame. */
export interface GlassInks {
  wash: number
  tint: number
  shade: number
  line: number
  fill: number
  pale: number
  /* The glass from deepest to lightest, two muted inks above it for a chosen people, and the step the people's own panes start from. */
  panes: readonly number[]
  ground: number
  coast: number
  /* The frame along a border with another people, -1 for none. */
  rim: number
}

export const TONES = 4
const made = new Map<number, GlassInks>()

export function glassInks(hue: number, tone: number): GlassInks {
  const key = hue * TONES + tone
  let inks = made.get(key)
  if (inks === undefined) {
    inks = { wash: washInk(hue), tint: tintInk(hue), shade: shadeInk(hue), line: lineInk(hue), fill: fillInk(hue), pale: edgeInk(hue), panes: [...GLASS_LUMA.map((_, step) => paneInk(hue, step)), tintInk(hue), shadeInk(hue)], ground: tone & 1, coast: (tone & 1) === 1 ? lineInk(hue) : shadeInk(hue), rim: tone >= 2 ? tintInk(hue) : -1 }
    made.set(key, inks)
  }
  return inks
}

export const lightOf = (ink: number): number => lumaOf(PALETTE_RGB[ink * 3], PALETTE_RGB[ink * 3 + 1], PALETTE_RGB[ink * 3 + 2])

const LIFT = Uint8Array.from({ length: 256 }, (_, ink) => (ink >= PALETTE_SIZE ? 0 : GLASS_STEPS.reduce((n, from) => n + (lightOf(ink) >= from ? 1 : 0), 0)))

/* Art seen through a pane that starts from step `from`: its light in the people's own glass, at most `lifts` steps lighter and never past step `most`. */
export function throughGlass(under: number, inks: GlassInks, from: number, lifts: number, most: number): number {
  return inks.panes[Math.min(most, from + Math.min(lifts, LIFT[under]))]
}

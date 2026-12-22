import { Framebuffer } from '../render/framebuffer'
import { aimPlates, drawFarPlates, drawNearPlates, type PlateLook, type PlateSuns } from '../render/plateShell'
import { PLATE_COUNT } from '../render/plates.constants'
import { paletteRgb, put } from './portraitPaint'
import { CLEAR } from './swarmPortrait.constants'

let sheet: Framebuffer | null = null

/* What a swarm adds to the portrait's key: it is painted again when a plate is added or lost, or the holder changes. */
export function swarmKey(look: PlateLook | undefined): string {
  return look === undefined ? '' : `${Math.round(look.swarm * PLATE_COUNT)}.${look.hue}.${look.seed}`
}

function lay(fb: Framebuffer, px: Uint8ClampedArray): void {
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] !== CLEAR) {
      put(px, i * 4, paletteRgb(fb.pixels[i]), 1)
    }
  }
}

/* The card portrait of a swarmed star, as its close-up draws it: the plates at `radius` with what `star` draws inside, a star of radius `core` or both suns of a close pair. */
export function paintPlates(look: PlateLook, px: Uint8ClampedArray, art: number, cx: number, cy: number, radius: number, core: number, star: () => void, pair: PlateSuns | null = null): void {
  sheet = sheet === null || sheet.width !== art ? new Framebuffer(art, art) : sheet
  const fb = sheet
  aimPlates(look, radius, core, 1, pair)
  fb.pixels.fill(CLEAR)
  drawFarPlates(fb, cx, cy)
  lay(fb, px)
  star()
  fb.pixels.fill(CLEAR)
  drawNearPlates(fb, cx, cy)
  lay(fb, px)
}

import { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'

const NONE = 255
const frames = new Map<number, Framebuffer>()

/* A frame of `art` pixels square to paint a portrait on with the map's own painters, and its copy into RGBA, clear where nothing was painted. */
export function portraitFrame(art: number): Framebuffer {
  let fb = frames.get(art)
  if (fb === undefined) {
    fb = new Framebuffer(art, art)
    frames.set(art, fb)
  }
  fb.clear(NONE)
  return fb
}

export function copyPortrait(fb: Framebuffer, px: Uint8ClampedArray): void {
  for (let k = 0; k < fb.pixels.length; k++) {
    const index = fb.pixels[k]
    if (index !== NONE) {
      px[k * 4] = PALETTE_RGB[index * 3]
      px[k * 4 + 1] = PALETTE_RGB[index * 3 + 1]
      px[k * 4 + 2] = PALETTE_RGB[index * 3 + 2]
      px[k * 4 + 3] = 255
    }
  }
}

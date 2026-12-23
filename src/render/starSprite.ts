import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { BOOK_MAX } from './star.constants'

/* A small picture baked once and copied: (2 reach + 1) squared inks round its middle, CLEAR where it shows nothing. Its dither is its own, so it does not crawl when the star moves. */
export interface Sprite {
  reach: number
  inks: Uint8Array
}

export const CLEAR = 255

export function emptySprite(reach: number): Sprite {
  const n = 2 * reach + 1
  return { reach, inks: new Uint8Array(n * n).fill(CLEAR) }
}

const at = (s: Sprite, x: number, y: number): number => (y + s.reach) * (2 * s.reach + 1) + x + s.reach

export function put(s: Sprite, x: number, y: number, ink: number): void {
  if (Math.abs(x) <= s.reach && Math.abs(y) <= s.reach) {
    s.inks[at(s, x, y)] = ink
  }
}

export function inkAt(s: Sprite, x: number, y: number): number {
  return Math.abs(x) <= s.reach && Math.abs(y) <= s.reach ? s.inks[at(s, x, y)] : CLEAR
}

/* Only where nothing is yet: light that leaves a disc is never over it. */
export function putUnder(s: Sprite, x: number, y: number, ink: number): void {
  if (inkAt(s, x, y) === CLEAR) {
    put(s, x, y, ink)
  }
}

/* The sprites of one kind of body by a number that says all their looks. */
export class SpriteBook {
  private readonly sprites = new Map<number, Sprite>()

  get(key: number): Sprite | undefined {
    return this.sprites.get(key)
  }

  keep(key: number, made: Sprite): Sprite {
    if (this.sprites.size >= BOOK_MAX) {
      this.sprites.clear()
    }
    this.sprites.set(key, made)
    return made
  }
}

/* `dim` under 1 drops pixels on the screen's own dither. */
export function blit(fb: Framebuffer, sx: number, sy: number, s: Sprite, dim = 1): void {
  if (dim <= 0) {
    return
  }
  const { reach, inks } = s
  const n = 2 * reach + 1
  const left = Math.round(sx) - reach
  const top = Math.round(sy) - reach
  const x0 = Math.max(0, -left)
  const x1 = Math.min(n, fb.width - left)
  for (let y = Math.max(0, -top); y < Math.min(n, fb.height - top); y++) {
    const from = y * n
    const to = (top + y) * fb.width + left
    for (let x = x0; x < x1; x++) {
      const ink = inks[from + x]
      if (ink !== CLEAR && (dim >= 1 || dim > bayer(left + x, top + y))) {
        fb.pixels[to + x] = ink
      }
    }
  }
}

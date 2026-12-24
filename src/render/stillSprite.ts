import { drawStillStar } from './closeStar'
import { STAR_KINDS } from './closeStar.constants'
import type { StarSurfaceLook } from './closeStarLook'
import { Framebuffer } from './framebuffer'
import { CLEAR, emptySprite, put, SpriteBook, type Sprite } from './starSprite'

/* A star's own face as its close-up shows it, small and still, for those the map tells apart by it (LB-144): baked once and copied. */

const FLAT_STEPS = 8
const KINDS = Object.keys(STAR_KINDS)
const kindNumber = new Map(KINDS.map((kind, k) => [kind, k]))

function bake(look: StarSurfaceLook, r: number): Sprite {
  const wide = r * (1 + look.oblate)
  const s = emptySprite(Math.ceil(wide))
  const n = 2 * s.reach + 1
  const fb = new Framebuffer(n, n)
  fb.pixels.fill(CLEAR)
  drawStillStar(fb, n / 2, n / 2, r, look)
  const lean = look.lean ?? 0
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
  for (let y = -s.reach; y <= s.reach; y++) {
    for (let x = -s.reach; x <= s.reach; x++) {
      if (((x * cos + y * sin) / wide) ** 2 + ((y * cos - x * sin) / r) ** 2 <= 1) {
        put(s, x, y, fb.pixels[(y + s.reach) * n + x + s.reach])
      }
    }
  }
  return s
}

/* The sprites of one kind of star; its flattening is kept in steps. */
export class StillSprites {
  private readonly book = new SpriteBook()

  of(look: StarSurfaceLook, r: number): Sprite {
    const halves = Math.round(r * 2)
    const flat = Math.round(look.oblate * 2 * FLAT_STEPS)
    const key = ((look.seed * 64 + halves) * (FLAT_STEPS + 1) + flat) * KINDS.length + (kindNumber.get(look.kind) ?? 0)
    return this.book.get(key) ?? this.book.keep(key, bake({ ...look, oblate: flat / 2 / FLAT_STEPS }, halves / 2))
  }
}

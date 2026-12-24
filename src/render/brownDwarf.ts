import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { paintBall, type Ball } from './starBall'
import { emitHalo } from './starGlow'
import { blit, emptySprite, put, type Sprite } from './starSprite'
import { StillSprites } from './stillSprite'
import { BROWN_HALO, BROWN_INKS, BROWN_POINT, POINT_BELOW_PX, SMALLEST_DISC_PX, SPRITE_MAX_PX } from './star.constants'
import { drawnRadius } from './starSize'
import { C } from './palette'

/* A brown dwarf on the map (LB-144): a small dark ball with its clouds torn open over a dull glow, the face its close-up and its card show. It wears no rays and does not twinkle. */

const faces = new StillSprites()
let point: Sprite | null = null
/* What it is until its own surface is made, where it is too large to keep. */
const EMBER: Ball = { pos: 0.05, blue: false }

/* The smallest disc has no room for a face: a warm middle in a dark ring. */
function speck(s: Sprite): Sprite {
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      put(s, x, y, BROWN_INKS[Math.abs(x) + Math.abs(y)])
    }
  }
  return s
}

function spriteOf(r: number, id: number): Sprite {
  if (r > SMALLEST_DISC_PX) {
    return faces.of({ kind: 'brown', spots: 0, oblate: 0, seed: id }, r)
  }
  point ??= speck(emptySprite(Math.ceil(r)))
  return point
}

/* `r` is its disc on screen, `light` the share of its glow that shows. */
export function drawBrownDwarf(fb: Framebuffer, sx: number, sy: number, r: number, id: number, dim: number, light: number): void {
  if (r < POINT_BELOW_PX) {
    const [px, py] = [Math.round(sx), Math.round(sy)]
    if (dim >= 1 || dim > bayer(px, py)) {
      fb.set(px, py, BROWN_POINT)
    }
  } else if (r > SPRITE_MAX_PX) {
    paintBall(fb, sx, sy, r, EMBER, dim)
  } else {
    blit(fb, sx, sy, spriteOf(drawnRadius(r), id), dim)
  }
  emitHalo(fb, sx, sy, BROWN_HALO.base + BROWN_HALO.perPx * r, C.starRed, BROWN_HALO.strength * light)
}

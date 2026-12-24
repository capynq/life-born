import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { cellsOf, cellTone, edgeAt, gasInk, plumeAt, toneAt, type CellTone } from './giantCells'
import { paintGiant } from './giantLarge'
import { BOIL_STEPS, COOL_INKS, SOOTY_INKS, GAS_PX, GIANT_SEEDS, LUMPS, PLUMES, SPRITE_MAX_PX } from './star.constants'
import { blit, emptySprite, put, SpriteBook, type Sprite } from './starSprite'

const TAU = 2 * Math.PI

const book = new SpriteBook()
const spot: CellTone = { heat: 0, shade: 0 }

/* A giant of radius r: its cells, a lumpy edge and the gas coming off it. */
function bake(r: number, seed: number, step: number, inks: readonly number[]): Sprite {
  const s = emptySprite(Math.ceil(r * LUMPS.most + GAS_PX))
  const cells = cellsOf(seed, step)
  const turn = (step / BOIL_STEPS) * TAU
  const gas = Math.max(1, Math.min(GAS_PX, r / 2))
  for (let y = -s.reach; y <= s.reach; y++) {
    for (let x = -s.reach; x <= s.reach; x++) {
      const d = Math.sqrt(x * x + y * y)
      if (d > r * LUMPS.most + gas) {
        continue
      }
      const a = Math.atan2(y, x)
      const edge = d < r * LUMPS.sure ? r : r * edgeAt(a, seed, turn)
      if (d > edge) {
        const out = (d - edge) / gas
        if (plumeAt(a, seed) && (1 - out) * PLUMES.cover > bayer(x, y)) {
          put(s, x, y, gasInk(out))
        }
        continue
      }
      const { heat, shade } = cellTone(cells, x / r, y / r, spot)
      const v = toneAt(heat, shade, Math.sqrt(Math.max(0, 1 - (d / edge) ** 2)))
      const i = Math.floor(v)
      put(s, x, y, v - i > bayer(x, y) ? inks[i + 1] : inks[i])
    }
  }
  return s
}

/* A giant at the step `boil` (0 to 1) of its cells' turn; `soot` is how far it is seen through its own soot, 0 to 1, and part of the way both faces show. */
export function drawGiantBall(fb: Framebuffer, sx: number, sy: number, r: number, id: number, boil: number, dim: number, soot = 0): void {
  if (soot < 1) {
    drawFace(fb, sx, sy, r, id, boil, dim, false)
  }
  if (soot > 0) {
    drawFace(fb, sx, sy, r, id, boil, dim * soot, true)
  }
}

function drawFace(fb: Framebuffer, sx: number, sy: number, r: number, id: number, boil: number, dim: number, sooty: boolean): void {
  const inks = sooty ? SOOTY_INKS : COOL_INKS
  const seed = id % GIANT_SEEDS
  const step = Math.floor(boil * BOIL_STEPS) % BOIL_STEPS
  if (r <= SPRITE_MAX_PX) {
    const size = Math.round(r * 2)
    const key = ((size * GIANT_SEEDS + seed) * BOIL_STEPS + step) * 2 + (sooty ? 1 : 0)
    blit(fb, sx, sy, book.get(key) ?? book.keep(key, bake(size / 2, seed, step, inks)), dim)
    return
  }
  paintGiant(fb, Math.round(sx), Math.round(sy), r, seed, step, dim, inks)
}

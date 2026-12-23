import { hash32 } from '../sim/rng'
import { bayer } from './dither'
import { C } from './palette'
import { DISC, SALT, SEEDS, YOUNG } from './star.constants'
import { emptySprite, put, SpriteBook, type Sprite } from './starSprite'

const book = new SpriteBook()

/* The dust ring a young star gathers from, tilted by its seed, and its two short jets: only what shows round and before the ball of YOUNG.px, which is drawn first. */
export function youngDisc(id: number): Sprite {
  const seed = id % SEEDS
  return book.get(seed) ?? book.keep(seed, bake(seed))
}

function bake(seed: number): Sprite {
  const s = emptySprite(Math.ceil(DISC.outer))
  const tilt = (hash32(seed, SALT.tilt) / 4294967296 - 0.5) * DISC.tilt
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  for (let y = -s.reach; y <= s.reach; y++) {
    for (let x = -s.reach; x <= s.reach; x++) {
      const v = (-x * sin + y * cos) / DISC.flat
      const d = Math.hypot(x * cos + y * sin, v)
      const behind = v <= 0 && x * x + y * y <= YOUNG.px * YOUNG.px
      const light = 1 - (d - DISC.inner) / (DISC.outer - DISC.inner)
      if (d >= DISC.inner && d <= DISC.outer && !behind && 0.35 + light * 0.8 > bayer(x, y)) {
        put(s, x, y, light > 0.62 ? C.ember : light > 0.3 ? C.rust : C.maroon)
      }
    }
  }
  for (let j = DISC.jetFrom; j <= DISC.jetTo; j++) {
    for (const side of [1, -1]) {
      if (j < 7 || (j & 1) === 1) {
        put(s, Math.round(sin * j * side), Math.round(-cos * j * side), j < 6 ? C.ice : j < 8 ? C.cyan : C.teal)
      }
    }
  }
  return s
}

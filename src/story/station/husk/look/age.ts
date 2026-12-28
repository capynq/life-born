import { hash, mix, type RGB } from '../../../base/math'
import { FRAME, SEAM, STAINED } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { lumps } from '../../look/shapes'
import { DECKS } from '../../plans/yard.constants'
import { AGED } from '../husk.constants'

const ROWS = 60
const DUST: RGB = [96, 92, 100]

/* All that is there grows pale, and rust comes through it in patches that run down. */
export function* age(p: Plate): Generator<void> {
  const { left, top, w, h } = p.box
  for (let y = top; y < top + h; y++) {
    for (let x = left; x < left + w; x++) {
      if (!p.has(x, y)) {
        continue
      }
      const much = lumps(x, y * 0.6, 26, 83)
      p.tint(x, y, DUST, AGED.grey + 0.1 * hash(x * 3 + y * 71, 5))
      if (much > AGED.stains) {
        p.tint(x, y, STAINED[1 + (hash(x + y * 97, 6) > 0.5 ? 1 : 0)], mix(0.2, AGED.deep, Math.min(1, (much - AGED.stains) * 5)))
      }
    }
    if ((y - top) % ROWS === ROWS - 1) {
      yield
    }
  }
  yield
}

/* Here and there a plate of the hull is gone, and one sees the ribs under it. */
export function bare(p: Plate): void {
  const { tile, lost } = AGED
  for (const [n, { y, r, x0, x1 }] of DECKS.entries()) {
    for (let k = 0; k * tile < x1 - x0 - tile; k++) {
      for (let row = 0; row * tile < r * 2 - tile; row++) {
        const salt = hash(k * 31 + row * 7 + n * 173, 91)
        const [left, top] = [x0 + k * tile, y - r + 6 + row * tile]
        if (salt > lost && !(n === 2 && left < 130)) {
          gone(p, left, top, tile + Math.floor(hash(k, 92) * 14), tile - 3)
        }
      }
    }
  }
}

function gone(p: Plate, x0: number, y0: number, wide: number, high: number): void {
  for (let y = y0; y < y0 + high; y++) {
    const bite = Math.floor(hash(y, 93 + x0) * 4)
    for (let x = x0 + bite; x < x0 + wide - bite; x++) {
      const rib = (x - x0) % 9 < 2 || (y - y0) % 11 === 5
      p.put(x, y, rib ? FRAME[2] : SEAM, 0, 0, 1)
    }
  }
}

import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { GLOVE, HINT, HINT_INKS, MOUSE_DOWN, MOUSE_UP, SPACE_DOWN, SPACE_UP } from './touchScene.constants'

function rows(fb: Framebuffer, art: readonly string[], x: number, y: number, shown: number): void {
  art.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (HINT_INKS[row[i]] !== undefined && row[i] !== '.' && shown > bayer(i, j)) {
        fb.set(x + i, y + j, HINT_INKS[row[i]])
      }
    }
  })
}

/* The Space bar and a mouse whose button go down together, and a hand that then touches: under the point, for one who has not found it. */
export function drawTouchHint(fb: Framebuffer, x: number, y: number, t: number, shown: number): void {
  const down = (t / HINT.beatS) % 1 < HINT.down
  const cx = Math.round(x)
  const cy = Math.round(y + HINT.y)
  rows(fb, down ? SPACE_DOWN : SPACE_UP, cx - 36, cy + 1, shown)
  rows(fb, down ? MOUSE_DOWN : MOUSE_UP, cx - 15, cy, shown)
  rows(fb, GLOVE, cx + 4, cy - (down ? 2 : 0), shown)
}

import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Spot } from '../cue'
import { INK, SIGNS } from '../hints.constants'
import { rowsAt } from '../keycap'
import { paintBack } from '../paintHints'
import { ECHO, REFUSED, STRIKE } from './echo.constants'

const { rows: SHIP, c: SHIP_INK } = SIGNS.ship

/* Over the place he clicked: a ship that stands on ground, struck out. `f`: how much of its time is over. */
export function paintRefusal(s: Screen, at: Spot, f: number): void {
  const { r, high, line, half } = REFUSED
  const [x, y] = [Math.round(at.x), Math.round(at.y) - high]
  const a = clamp(f * ECHO.no * REFUSED.comes) * clamp((1 - f) * 4)
  paintBack(s, x, y, r + REFUSED.back, r + REFUSED.back, a)
  const [left, top] = [x - (SHIP[0].length >> 1), y - (SHIP.length >> 1) - 1]
  rowsAt(s, SHIP, left + 1, top + 1, INK.dark, a * 0.8)
  rowsAt(s, SHIP, left, top, SHIP_INK, a * REFUSED.ship)
  for (let k = -half; k <= half; k++) {
    s.ink(x + k, y + line, SHIP_INK, a * REFUSED.ship)
  }
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j)
      if (d <= r + 0.4 && (d > r - 1.2 || Math.abs(i + j) < 1)) {
        s.ink(x + i, y + j, STRIKE.ink, a)
      }
    }
  }
}

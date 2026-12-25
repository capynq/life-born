import type { Screen } from '../base/screen'
import { clamp } from '../base/math'
import type { Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import { SHADOW } from '../land/pilot/pilot.constants'
import { DROP } from './leap.constants'

/* Two hoops under his boots, from the lowest row of his legs: flat while he stands on them, pressed as he lands, open in the air. */
export function springRows(boots: string, { aloft, bend }: Pilot): string[] {
  const at = (i: number): boolean => boots[i] === 'b'
  const ends = Array.from(boots, (_, i) => ((at(i) && !at(i + 1)) || (!at(i) && at(i + 1)) ? 'o' : '.')).join('')
  const low = Array.from(boots, (_, i) => (at(i) && at(i + 1) ? 'o' : '.')).join('')
  return aloft ? [ends, ends, low] : bend > 0.6 ? [low] : [ends, low]
}

/* His shadow straight under him, where he would come down: smaller and fainter the higher he is. */
export function paintDrop(p: Screen, { col, row, climb }: Pilot, here: Here): void {
  const k = clamp(climb / DROP.high)
  const half = DROP.half + (DROP.least - DROP.half) * k
  const from = Math.round(row)
  for (let j = -3; j <= 3; j++) {
    for (let i = -8; i <= 8; i++) {
      if ((i / half) ** 2 + (j / (half * 0.42)) ** 2 < 1) {
        const x = here.x(col + i)
        const y = here.y(row + j, col + i)
        if (!here.hides(x, y, from)) {
          p.ink(x, y, SHADOW, DROP.a * (1 - 0.45 * k))
        }
      }
    }
  }
}

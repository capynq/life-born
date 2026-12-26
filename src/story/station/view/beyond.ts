import type { Screen } from '../../base/screen'
import { paintFace } from '../../land/view/face'
import type { Sheet } from '../../globes/globeClient'
import { BEYOND } from './view.constants'

const clampTo = (v: number, most: number): number => (v < 0 ? 0 : v > most ? most : v)

/* The sky about a view that is nearer or farther: its middle stays the picture's middle, and it hardly moves; at its edge it stands. `ex`, `ey`: how far the view has gone from its first place. */
export function laySky(s: Screen, sky: Screen, ex: number, ey: number): void {
  const dx = clampTo(Math.round((sky.w - s.w) / 2 + ex * BEYOND.sky), sky.w - s.w)
  const dy = clampTo(Math.round((sky.h - s.h) / 2 + ey * BEYOND.sky), sky.h - s.h)
  for (let j = 0; j < s.h; j++) {
    const o = (j + dy) * sky.w + dx
    s.px32.set(sky.px32.subarray(o, o + s.w), j * s.w)
  }
}

/* How large that world is, from all of the station, 0, to its own cells, 1. */
export const worldR = (close: number): number => BEYOND.r * BEYOND.all ** (1 - close)

/* The world it goes round, deep under it. X, Y: the station's own middle on the sheet; `ex`, `ey` how far the view has gone from its first place. */
export function layWorld(s: Screen, sheet: Sheet | null, X: number, Y: number, ex: number, ey: number, r: number = BEYOND.r): void {
  if (sheet !== null) {
    const k = 1 - BEYOND.slide
    paintFace(s, sheet, X + Math.round(BEYOND.x + ex * k), Y + Math.round(BEYOND.y + ey * k), r, 1)
  }
}

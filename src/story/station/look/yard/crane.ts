import { FRAME, RAIL } from '../look.constants'
import type { Plate } from '../plate'
import { barIn, drumIn, flatIn, trussIn } from './clip'
import type { Dyes } from './inks'

/* The crane stands in its own cells: 0 is where its tower stands along the way, up and down as in the yard. */
export const CRANE_BOX = { left: -136, top: -446, w: 364, h: 122 } as const

const STEEL = [FRAME[1], FRAME[2]] as const

export function* layCrane(p: Plate, dyes: Dyes): Generator<void> {
  drumIn(p, -34, 34, -340, 13, 13, (i) => ((i + 900) % 17 < 8 ? RAIL : FRAME[1]))
  trussIn(p, { x0: 0, y0: -346, x1: 0, y1: -418, wide: 14, step: 16, rail: 3, inks: STEEL })
  trussIn(p, { x0: 0, y0: -416, x1: 210, y1: -388, wide: 16, step: 18, rail: 4, inks: STEEL })
  trussIn(p, { x0: 0, y0: -416, x1: -96, y1: -400, wide: 16, step: 18, rail: 4, inks: STEEL })
  yield
  flatIn(p, { x0: -128, y0: -414, x1: -92, y1: -386 }, () => dyes.mid)
  barIn(p, 0, -440, 206, -392, 1, FRAME[3])
  barIn(p, 0, -440, -96, -406, 1, FRAME[3])
  barIn(p, 0, -418, 0, -441, 4, FRAME[2])
  flatIn(p, { x0: 14, y0: -378, x1: 40, y1: -352 }, (x, y) => (x < 16 || x > 37 || y < -375 || y > -355 ? dyes.mid : dyes.pale))
}

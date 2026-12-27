import { hex } from '../../../base/math'
import { BRASS, CLOTH, FRAME, PLATE, RAIL, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, flat } from '../../look/shapes'
import type { Spot } from '../../plans/plan'

const DEEP = hex('#1b1826')

/* Half as wide and half as high as its hollow is, and how thick the frame about that. */
export const SAFE = { w: 12, h: 9, frame: 3 } as const

/* One leaf of its door: it turns on its outer edge, narrower and narrower, and then lies open beside the frame. `side`: -1 the left one. */
function leaf(p: Plate, { x, y }: Spot, side: -1 | 1, f: number): void {
  const { w, h, frame } = SAFE
  const open = f > 0.5
  const wide = Math.round(open ? (f - 0.5) * 2 * 8 : (1 - f * 2) * w)
  const from = x + side * (open ? w + frame : w)
  const to = from + side * (open ? wide : -wide)
  flat(p, { x0: Math.min(from, to), y0: y - h, x1: Math.max(from, to), y1: y + h }, (i, j) => {
    const v = Math.abs(j - y + 0.5)
    return open ? (v > h - 2 || i === from ? FRAME[3] : CLOTH[1]) : v > h - 1 ? SEAM : v < 1 && Math.abs(i - to) < 4 ? RAIL : PLATE[2]
  }, side * (open ? 0.5 : -f), 0)
}

/* The safe of the last room, its two leaves `f` of the way open: padded within, with two claws that hold what is in it. */
export function laySafe(p: Plate, at: Spot, f: number): void {
  const { x, y } = at
  const { w, h, frame } = SAFE
  flat(p, { x0: x - w - frame, y0: y - h - 2, x1: x + w + frame, y1: y + h + 2 }, (i, j) => (Math.abs(i - x + 0.5) > w + 1 && Math.abs(j - y + 0.5) > h ? BRASS[3] : FRAME[2]))
  flat(p, { x0: x - w, y0: y - h, x1: x + w, y1: y + h }, (i, j) => ((i - j + 60) % 6 === 0 || (i + j + 60) % 6 === 0 ? DEEP : CLOTH[0]))
  for (const side of [-1, 1] as const) {
    bar(p, x + side * (w - 1), y + 3, x + side * (w - 4), y + h - 2, 2, BRASS[2])
    leaf(p, at, side, f)
  }
  if (f < 0.15) {
    ball(p, x, y, 4, (i, j) => (Math.hypot(i - x, j - y) < 1.6 ? BRASS[3] : BRASS[2]))
  }
}

/* What holds a cell on the wall: two fingers and a strip of the colour that tells what belongs there. */
export function layClip(p: Plate, { x, y }: Spot): void {
  flat(p, { x0: x - 5, y0: y - 3, x1: x + 5, y1: y + 4 }, (i) => (Math.abs(i - x + 0.5) > 4 ? BRASS[2] : FRAME[1]))
}

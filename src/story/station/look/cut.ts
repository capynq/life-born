import type { Screen } from '../../base/screen'
import { inBox, inHollow, type Plan, type Room } from '../plans/plan'
import { CUT } from './look.constants'
import type { Plate } from './plate'

type Hollow = Pick<Plan, 'rooms' | 'doors'>

/* How far outside a room a place is, in whole cells; 0 within. */
function outside({ x0, y0, x1, y1, round }: Room, x: number, y: number): number {
  const box = Math.max(x0 - x, x - x1 + 1, y0 - y, y - y1 + 1)
  return Math.max(0, box, round === undefined ? 0 : Math.ceil(Math.hypot(x + 0.5 - round.x, y + 0.5 - round.y) - round.r))
}

/* The rim of the opened wall, cut through. */
export function rim(p: Plate, at: Hollow): void {
  const { wide } = CUT
  for (const r of at.rooms) {
    for (let x = r.x0 - wide; x < r.x1 + wide; x++) {
      for (let y = r.y0 - wide; y < r.y1 + wide; y++) {
        const deep = outside(r, x, y)
        if (deep <= wide && !inHollow(at, x, y)) {
          p.put(x, y, deep === 1 || deep === wide ? CUT.ink : CUT.core, 0, 0, 1)
        }
      }
    }
  }
}

/* The edge of the cut shines a little of itself, so that one sees where the wall is open. */
export function paintCut(s: Screen, X: number, Y: number, at: Hollow, a: number): void {
  for (const { x0, y0, x1, y1, round } of at.rooms) {
    if (round !== undefined) {
      const { x, y, r } = round
      const n = Math.ceil(r * 7)
      let last = NaN
      for (let k = 0; k < n; k++) {
        const [i, j] = [Math.floor(x + Math.cos((k / n) * 2 * Math.PI) * (r + 0.5)), Math.floor(y + Math.sin((k / n) * 2 * Math.PI) * (r + 0.5))]
        if (i * 4096 + j !== last && j < y1 && !at.doors.some((d) => inBox(d, i, j))) {
          s.ink(X + i, Y + j, CUT.ink, a)
        }
        last = i * 4096 + j
      }
      const half = Math.floor(Math.sqrt(Math.max(0, r * r - (y1 - y) ** 2)))
      for (let i = x - half; i < x + half; i++) {
        s.ink(X + i, Y + y1, CUT.ink, a)
      }
      continue
    }
    for (let x = x0; x < x1; x++) {
      s.ink(X + x, Y + y0 - 1, CUT.ink, a)
      s.ink(X + x, Y + y1, CUT.ink, a)
    }
    for (let y = y0; y < y1; y++) {
      for (const x of [x0 - 1, x1]) {
        if (!inHollow(at, x, y)) {
          s.ink(X + x, Y + y, CUT.ink, a)
        }
      }
    }
  }
}

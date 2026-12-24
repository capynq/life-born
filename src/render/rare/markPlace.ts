import { Z0 } from '../closeup'
import { MARK_FULL_PX } from './rare.constants'

/* Where a star that wears a mark is drawn: its middle and radius in art pixels, the id its looks come from, the share of it that shows, and how far what it wears has opened out: 1 near by. */
export interface MarkPlace {
  x: number
  y: number
  r: number
  id: number
  dim: number
  open: number
}

/* A star on the map is drawn far larger than it is, and what it wears is not: that lies close round it from afar and opens out with the zoom, until the star has its own size (LB-138: nothing keeps one size on screen). */
export const openAt = (zoom: number): number => Math.min(1, zoom / Z0)

/* A mark comes in as its star grows from a point to a disc. */
export function shownAt(r: number): number {
  const t = Math.min(1, Math.max(0, (r - MARK_FULL_PX[0]) / (MARK_FULL_PX[1] - MARK_FULL_PX[0])))
  return t * t * (3 - 2 * t)
}

export function smooth(from: number, to: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

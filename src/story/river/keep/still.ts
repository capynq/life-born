import type { Ground } from '../../land/ground/ground'
import type { Bend } from '../run/stream'
import { longOf, type Course } from './course'

const BACK = 5

/* The way of a river that has long found it, with how it falls on this ground, for its gleams. */
export function stillOf(g: Pick<Ground, 'w' | 'rows' | 'floor'>, { legs }: Course): Bend[] {
  const high = (col: number, row: number): number => g.floor[Math.min(g.rows - 1, Math.max(0, Math.round(row))) * g.w + Math.min(g.w - 1, Math.max(0, Math.round(col)))]
  return legs.flatMap((leg) => longOf(leg).map((at, k, all) => {
    const back = all[Math.max(0, k - BACK)]
    return { ...at, fall: Math.max(0, (high(back.col, back.row) - high(at.col, at.row)) / 2) }
  }))
}

import { placeOn } from '../../land/edge/spots'
import { FRAME } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'

const RIM = 8

/* Where a thing that lies on the ground about one spot lies on the ground about another; null where it is not on that one, or is only seen from beyond a pole. */
export function lieOn(from: number, at: Cell, to: number): Cell | null {
  const { over, col, row } = placeOn(from, at, to)
  return !over && col >= RIM && row >= RIM && col < FRAME.w - RIM && row < FRAME.h - RIM ? { col, row } : null
}

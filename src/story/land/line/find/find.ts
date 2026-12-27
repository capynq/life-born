import type { Gear } from '../../../gear/gear'
import type { Bench } from '../../../hands/bench'
import type { Thing } from '../../../hands/things/load'
import type { Loose } from '../../../hands/things/loose'
import { INK, LINE as PIECE, LINE_PLACE } from '../../../line/line.constants'
import { ringSearch } from '../../../village/lay/lie'
import { FORE, MIDDLE } from '../../ground/ground.constants'
import type { Cell } from '../../here'
import { FIND } from './find.constants'

/* Undefined is one who began with all he has. */
export const ownsLine = (gear: Gear | undefined): boolean => gear === undefined || gear.wears(PIECE) || gear.hung.includes(PIECE)

/* It lies within sight of where he first comes down, until he has it from there or from a station. */
export function lineThing(gear: Gear | undefined, isOpen: (at: Cell) => boolean): Thing[] {
  if (ownsLine(gear)) {
    return []
  }
  const from = { col: MIDDLE.col + FIND.x, row: MIDDLE.row + FIND.y * FORE }
  const at = ringSearch(from, FIND.step, FIND.seek, isOpen)
  return at === null ? [] : [{ kind: 'line', col: Math.round(at.col), row: Math.round(at.row), id: FIND.id, shape: 0, air: null }]
}

/* He hangs it on his belt the moment he takes it, and has it in hand. */
export function takesLine(gear: Gear, { pilot }: Bench, loose: Loose, at: { x: number; y: number }): void {
  gear.wear(PIECE, LINE_PLACE)
  gear.take(LINE_PLACE)
  pilot.stop()
  pilot.goal = null
  loose.cheer(at, pilot.row + 1, 12, 34, INK.own)
}

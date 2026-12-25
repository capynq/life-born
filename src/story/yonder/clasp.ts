import { seenAt, type Bench } from '../hands/bench'
import type { Loose } from '../hands/things/loose'
import { GLAD } from '../hands/things/inks.constants'
import type { Cell } from '../land/here'

/* The hoops go on his boots the moment he takes them: from now on he leaps. */
export function clasp({ finds, here, pilot }: Bench, loose: Loose, at: Cell): void {
  finds.lore.grown.springs = true
  pilot.stop()
  pilot.bend = 1
  loose.cheer({ x: pilot.col, y: seenAt(here, at) - 2 }, pilot.row + 1, 12, 34, GLAD)
}

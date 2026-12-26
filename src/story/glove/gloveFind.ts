import type { Gear } from '../gear/gear'
import type { Bench } from '../hands/bench'
import { GLAD } from '../hands/things/inks.constants'
import type { Thing } from '../hands/things/load'
import type { Loose } from '../hands/things/loose'
import type { Cell } from '../land/here'
import { offBy, ringSearch } from '../village/lay/lie'
import type { Hamlet } from '../village/village'
import { GLOVE, GLOVE_ID, GLOVE_PLACE, LIES } from './glove.constants'

export const ownsGlove = (gear: Gear | undefined): boolean => gear === undefined || gear.wears(GLOVE) || gear.hung.includes(GLOVE)

/* It lies before the first village one comes to, where she sets down, until he has it. */
export function gloveThing(home: Hamlet | undefined, gear: Gear | undefined, isOpen: (at: Cell) => boolean): Thing[] {
  if (home === undefined || ownsGlove(gear)) {
    return []
  }
  const at = ringSearch(offBy(home.hearth, 0, home.reach + LIES.beyond), LIES.step, LIES.seek, isOpen)
  return at === null ? [] : [{ kind: 'glove', col: Math.round(at.col), row: Math.round(at.row), id: GLOVE_ID, shape: 0, air: null }]
}

/* He puts it on the moment he takes it. */
export function don(gear: Gear, { pilot }: Bench, loose: Loose, at: { x: number; y: number }): void {
  gear.wear(GLOVE, GLOVE_PLACE)
  pilot.stop()
  pilot.goal = null
  loose.cheer(at, pilot.row + 1, 12, 34, GLAD)
}

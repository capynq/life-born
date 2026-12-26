import type { Cell } from '../land/here'
import { FORE } from '../land/ground/ground.constants'
import type { Pilot } from '../land/pilot/pilot'
import { NAY } from '../land/pilot/pilot.constants'
import { apart } from '../village/lay/lie'
import type { Met } from './bench'
import { ARM } from './hands.constants'

/* He wants something of one who lives here. `sent`: where that one stood when he was last sent there. */
export interface Meeting {
  what: 'give' | 'ask'
  to: Met
  sent: Cell | null
  /* That one was knocked over, and he stands before him until he is up again. */
  waits?: boolean
}

/* Whether he has to wait yet before the one he came to; when that one is up, a moment more, so that he has seen what is held out to him. */
export function waitsFor(k: Meeting): boolean {
  const lies = (k.to.at.fallen ?? 0) > 0
  const waits = lies || k.waits === true
  k.waits = lies
  if (waits) {
    k.sent = null
  }
  return waits
}

/* He goes after one who may walk on: true once he stands before him, null when he comes no nearer, and then he shakes his head. */
export function goesTo(k: Meeting, pilot: Pilot): boolean | null {
  const { at, near } = k.to
  if (apart(at, pilot) < near) {
    pilot.goal = null
    pilot.turn(at.col - pilot.col, (at.row - pilot.row) / FORE)
    return true
  }
  if (k.sent !== null && pilot.goal === null) {
    pilot.nay = NAY.s
    return null
  }
  if (k.sent === null || apart(at, k.sent) > ARM.strays) {
    k.sent = { col: at.col, row: at.row }
    pilot.goal = k.sent
  }
  return false
}

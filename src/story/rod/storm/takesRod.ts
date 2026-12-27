import type { Gear } from '../../gear/gear'
import type { Bench } from '../../hands/bench'
import type { Loose } from '../../hands/things/loose'
import { ROD, ROD_PLACE, VOLT } from '../rod.constants'

/* He draws it from the stones and has it in hand. */
export function takesRod(gear: Gear, { pilot }: Bench, loose: Loose, at: { x: number; y: number }): void {
  gear.wear(ROD, ROD_PLACE)
  pilot.stop()
  pilot.goal = null
  loose.cheer(at, pilot.row + 1, 14, 40, VOLT.own)
}

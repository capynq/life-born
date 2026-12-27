import { smooth } from '../../base/math'
import { layFrame, layShell, layTrim } from '../look/watch/hull'
import { layRooms } from '../look/watch/rooms'
import { DARK } from '../view/view.constants'
import { block, cone, type StillPlan } from './plan'
import { ADRIFT, BOX, DOCK, DOORS, LOADS, GLOOM, MAST, OPEN, ROOMS, VIEW } from './watch.constants'

/* The dark post by the first star she leaps to: a beam, a mouth, a node and two drums, and the one who watched is gone. */
export const WATCH: StillPlan = {
  kind: 'watch', box: BOX, dock: DOCK, rooms: ROOMS, doors: DOORS, mast: MAST, loads: LOADS, adrift: ADRIFT, ...VIEW, weighs: { out: 'none', within: 'little', open: OPEN }, gloom: [GLOOM],
  hard: [
    block(-312, -12, -192, 14), block(DOCK.x - 40, DOCK.sole, DOCK.x + 40, -12), block(-138, -12, -60, 14),
    block(-76, -41, -56, -7), block(-60, -34, 0, 34), block(0, -58, 240, 58), cone(240, 268, 0, 58, 24),
  ],
  /* The far ends of the rooms are the hardest to make out. */
  dark: (x) => DARK.rooms + (DARK.ends - DARK.rooms) * Math.max(1 - smooth(-30, 6, x), smooth(196, 222, x)),
  lays: { frame: layFrame, shell: layShell, trim: layTrim, rooms: layRooms },
}

import { layFrame, layShell, layTrim } from '../look/relay/hull'
import { layRooms } from '../look/relay/room'
import { DARK } from '../view/view.constants'
import { beam, block, cone, globe, type StillPlan } from './plan'
import { ADRIFT, BALL, BOX, CALLS, DOCK, DOORS, LOADS, MAST, ROD, ROOMS, VIEW } from './relay.constants'

/* The other pilot's voice: one round room, two sails and a rod, by a star on the way. It has been silent since its tip broke off. */
export const RELAY: StillPlan = {
  kind: 'relay', box: BOX, dock: DOCK, rooms: ROOMS, doors: DOORS, mast: MAST, loads: LOADS, adrift: ADRIFT, calls: CALLS, ...VIEW, weighs: { out: 'none', within: 'little' },
  hard: [
    block(-152, 2, 10, 26), block(DOCK.x - 40, DOCK.sole, DOCK.x + 40, 2), block(-10, -28, 14, 6),
    globe(BALL.x, BALL.y, BALL.r), cone(84, 104, 0, 24, 13), beam(ROD.x0, ROD.y0, ROD.x1, ROD.y1, ROD.wide),
  ],
  dark: () => DARK.rooms,
  lays: { frame: layFrame, shell: layShell, trim: layTrim, rooms: layRooms },
}

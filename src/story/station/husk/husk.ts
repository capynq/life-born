import { hash } from '../../base/math'
import { buildersOf } from '../ofPeople'
import { block, cone, type StillPlan } from '../plans/plan'
import { BRIDGE, DECKS, DOCK, NOSE, SHAFT, SLIP, STEPS, UNDER } from '../plans/yard.constants'
import { BRIDGE_ROOM, HOLLOWS, WELL } from '../plans/yardRooms.constants'
import { inRow } from '../ships/row'
import { DARK } from '../view/view.constants'
import { grownTo } from '../yard/growth'
import { dyesOf } from '../look/yard/inks'
import type { Hard } from '../plans/plan'
import type { ShipLook } from '../ships/make'
import { ADRIFT, BOX, DOORS, FIND, HATCH, HEAD, HOLD, LAMP, LEFT, LID, MAST, SHELL, SILL, TORN, VIEW } from './husk.constants'
import { findOf } from './husks'
import { layOutside, layShut } from './look/outside'
import { layInside } from './look/inside'

const SALT = 1801

const HOUSE: readonly Hard[] = [
  ...DECKS.flatMap(({ y, r, x0, x1 }, n): Hard[] => [
    block(x0, y - r, x1, y + r), cone(x1, x1 + NOSE.len, y, r, r * NOSE.share), ...(n === 2 ? [] : [cone(x0 - NOSE.len, x0, y, r * NOSE.share, r)]),
  ]),
  block(20, -172, 398, 60), block(SHAFT.x - SHAFT.r - 10, SHAFT.top - 16, SHAFT.x + SHAFT.r + 10, SHAFT.top + 8), block(SHAFT.x - SHAFT.r, SHAFT.top, SHAFT.x + SHAFT.r, SHAFT.foot),
  block(-312, -12, -56, 10), block(DOCK.x - 40, DOCK.sole, DOCK.x + 40, -12), block(-76, -41, -56, -7), block(-60, -34, 0, 34),
  block(BRIDGE.x0, BRIDGE.y - BRIDGE.half, BRIDGE.x1, BRIDGE.y + BRIDGE.half), block(UNDER.x0, UNDER.y - UNDER.half, UNDER.x1, UNDER.y + UNDER.half),
  block(SLIP.from, SLIP.up - SLIP.half - 3, TORN.hard, SLIP.up + SLIP.half), block(SLIP.low, SLIP.down - SLIP.half - 3, TORN.hard, SLIP.down + SLIP.half),
  block(SHELL.x0, SHELL.y0, SHELL.x1, SHELL.y1), block(SILL.x0, SILL.y0, SILL.x1, SILL.y1),
  ...STEPS.map(({ x0, x1, y }) => block(x0, y, x1, y + 5)),
]

/* Who they were, and the ship they never ended: all by the seed of the station. */
function lookOf(seed: number): ShipLook {
  const by = buildersOf(seed, Math.floor(hash(seed, SALT) * 1e4), null)
  const ship = Math.floor(hash(seed, SALT + 1) * LEFT.ship)
  const make = inRow(by, ship)
  return { make, hull: grownTo(make, ship, LEFT.least + LEFT.more * hash(seed, SALT + 2)), dyes: dyesOf(by.dye), sign: by.sign }
}

const MADE = new Map<number, StillPlan>()

/* The yard of a people that is gone, always the same one for a seed; only the last one asked for is remembered. */
export function huskPlan(seed: number): StillPlan {
  const known = MADE.get(seed)
  if (known !== undefined) {
    return known
  }
  const look = lookOf(seed)
  const plan: StillPlan = {
    kind: 'husk', box: BOX, dock: DOCK, rooms: [...HOLLOWS, HEAD, HOLD], doors: DOORS, mast: MAST, loads: { [findOf(seed)]: FIND.at }, adrift: ADRIFT, rests: 1 / 3, ...VIEW,
    weighs: { out: 'none', within: 'little', parts: [{ box: { ...WELL, y0: LID.y0 }, now: 'none' }] },
    gloom: [{ room: BRIDGE_ROOM, lamp: LAMP }, { room: { ...WELL, y0: HEAD.y0 } }, { room: { ...HOLD, x0: BRIDGE_ROOM.x1, x1: HATCH.x1 } }],
    shaft: { ...WELL, y0: LID.y0 },
    hard: [...HOUSE, ...look.make.hard(() => look.hull).filter(({ x1 }) => x1 < TORN.hard)],
    dark: () => DARK.rooms,
    back: (x, y) => look.make.back(look.hull, x, y),
    lays: { frame: (p) => layOutside(p, look), shell: layShut, trim: () => undefined, rooms: (p) => layInside(p, look) },
  }
  MADE.clear()
  MADE.set(seed, plan)
  return plan
}

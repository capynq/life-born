import type { Make } from '../ships/make'
import type { Hull } from '../yard/growth'
import type { Airlock } from '../lock/airlock'
import { block, cone, type Hard, type Plan } from './plan'
import { BOX, BRIDGE, DECKS, DOCK, HOLD, LOADS, MAST, NOSE, SHAFT, SLIP, STEPS, TUBE, UNDER, VIEW } from './yard.constants'
import { HOLLOWS, INNER, LOCK, MOUTH, WAYS, WELL } from './yardRooms.constants'

const decks = DECKS.flatMap(({ y, r, x0, x1 }, n): Hard[] => [
  block(x0, y - r, x1, y + r), cone(x1, x1 + NOSE.len, y, r, r * NOSE.share), ...(n === 2 ? [] : [cone(x0 - NOSE.len, x0, y, r * NOSE.share, r)]),
])

/* The house, the slip and the ways of the yard; what of the ship is hard changes with her. */
const YARD_HARD: readonly Hard[] = [
  ...decks,
  block(20, -172, 398, 60), block(SHAFT.x - SHAFT.r - 10, SHAFT.top - 16, SHAFT.x + SHAFT.r + 10, SHAFT.top + 8), block(SHAFT.x - SHAFT.r, SHAFT.top, SHAFT.x + SHAFT.r, SHAFT.foot),
  block(-312, -12, -56, 10), block(DOCK.x - 40, DOCK.sole, DOCK.x + 40, -12), block(-76, -41, -56, -7), block(-60, -34, 0, 34),
  block(BRIDGE.x0, BRIDGE.y - BRIDGE.half, BRIDGE.x1, BRIDGE.y + BRIDGE.half), block(TUBE.x0, -TUBE.r, TUBE.x1, TUBE.r), block(UNDER.x0, UNDER.y - UNDER.half, UNDER.x1, UNDER.y + UNDER.half),
  block(SLIP.from, SLIP.up - SLIP.half - 3, SLIP.to, SLIP.up + SLIP.half), block(SLIP.low, SLIP.down - SLIP.half - 3, SLIP.to, SLIP.down + SLIP.half),
  ...STEPS.map(({ x0, x1, y }) => block(x0, y, x1, y + 5)),
]

/* What lets one in: which ways are open now, and what the lock weighs. */
type Lets = Pick<Airlock, 'doors' | 'weight'>
/* A lock with nobody to mind it stands open. */
const OPEN: Lets = { doors: [MOUTH, INNER, ...WAYS], weight: 'full' }

/* The yard of a people that has left its world, by the star it rose at. */
export const yardPlan = (make: () => Make, hull: () => Hull, lock: Lets = OPEN): Plan => ({
  kind: 'yard', box: BOX, dock: DOCK, rooms: HOLLOWS, mast: MAST, loads: LOADS, adrift: [], hold: HOLD, rests: 1 / 3, ...VIEW,
  weighs: { out: 'full', within: 'full', parts: [{ box: LOCK, get now() { return lock.weight } }, { box: WELL, now: 'none' }] },
  get doors() { return lock.doors },
  get hard() { return [...YARD_HARD, ...make().hard(hull)] },
  dark: () => 1, back: (x, y) => make().back(hull(), x, y),
})

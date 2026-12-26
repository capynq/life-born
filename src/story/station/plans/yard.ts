import { edgeOf, girth, type Hull } from '../yard/growth'
import { WITHIN } from '../yard/growth.constants'
import { block, cone, type Hard, type Plan } from './plan'
import { BOX, BRIDGE, DECKS, DOCK, DOORS, HOLD, HULL, LOADS, MAST, NOSE, SHAFT, SLIP, STEPS, TUBE, UNDER, VIEW } from './yard.constants'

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

/* What of the ship one can stand on: a ridge along the heads of her ribs as far as they go, her keel, and her tanks once they are in. */
const shipHard = (hull: () => Hull): readonly Hard[] => {
  const ridge = (x: number): number => HULL.y - girth(x)
  const there = (x: number): boolean => x < HULL.x0 + hull().bays * HULL.rib
  return [
    { x0: HULL.x0 + 56, x1: HULL.x1, top: ridge, foot: (x) => ridge(x) + (there(x) ? 8 : 0) },
    { x0: HULL.x0 + 60, x1: HULL.x1 + 26, top: () => HULL.y - 8, foot: () => HULL.y + (hull().bays > 0 ? 8 : -9) },
    ...WITHIN.tanks.map((from, n): Hard => ({ x0: 860 + n * 150, x1: 964 + n * 150, top: () => HULL.y - (n === 0 ? 74 : 86), foot: () => HULL.y + (hull().grown > from ? 86 : -90) })),
  ]
}

/* Her upper half as far as she is clad: whoever points at it means her back. */
const backOf = (hull: Hull, x: number, y: number): number | null => (y < HULL.y - 20 && y >= HULL.y - girth(x) && x > HULL.x0 + 56 && x < edgeOf(hull) ? Math.floor(HULL.y - girth(x)) : null)

/* The yard of a people that has left its world, by the star it rose at. */
export const yardPlan = (hull: () => Hull): Plan => ({
  kind: 'yard', box: BOX, dock: DOCK, rooms: [], doors: DOORS, mast: MAST, loads: LOADS, adrift: [], hold: HOLD, rests: 1 / 3, ...VIEW,
  hard: [...YARD_HARD, ...shipHard(hull)],
  dark: () => 1, back: (x, y) => backOf(hull(), x, y),
})

import { hex, ramp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { DARK } from '../../paint/ship.constants'

/* The doorway about its middle: half as wide, from its lintel to its sill, how thick its frame is; the ladder's rails and rungs. */
const DOOR = { half: 2.7, top: -3.9, foot: 1.6, frame: 0.42, round: 1.3 } as const
const LADDER = { half: 2, rail: 0.36, every: 1.7, rung: 0.27 } as const
const LIGHT = ramp('#e88a3c', '#f6ab54', '#ffcb74', '#ffe6a4', '#fff6d8')
const RUNG = hex('#b9c2dc')

/* Her hatch from near: a round-headed doorway with the light of the cabin in it, and the ladder down from its sill. */
export function paintHatch(p: Screen, x0: number, y0: number, door: number, long: number): void {
  p.spread(x0 - 3, y0 - 5, x0 + 3, y0 + 2, door, (px, py, grain) => {
    const x = Math.abs(px - x0)
    const y = py - y0
    const head = Math.max(0, DOOR.top + DOOR.round - y)
    const side = Math.max(0, x - DOOR.half + DOOR.round)
    const inside = head > 0 && side > 0 ? DOOR.round - Math.hypot(head, side) : Math.min(DOOR.half - x, y - DOOR.top, DOOR.foot - y)
    if (inside < 0) {
      return null
    }
    if (inside < DOOR.frame) {
      return DARK[1]
    }
    if (y > DOOR.foot - DOOR.frame * 2) {
      return DARK[4]
    }
    const lit = 1 - Math.hypot(x * 0.8, y + 0.4) / 3.4
    return LIGHT[Math.max(0, Math.min(4, Math.floor(lit * 4.4 + grain)))]
  })
  p.spread(x0 - 3, y0 + 2, x0 + 3, y0 + long, 1, (px, py) => {
    const x = px - x0
    const off = Math.abs(Math.abs(x) - LADDER.half)
    if (off < LADDER.rail) {
      return off < LADDER.rail * 0.45 ? DARK[4] : x < 0 ? DARK[2] : DARK[1]
    }
    const y = (((py - y0) / LADDER.every) % 1) * LADDER.every
    return Math.abs(x) < LADDER.half && y < LADDER.rung * 2 ? (y < LADDER.rung ? RUNG : DARK[2]) : null
  })
}

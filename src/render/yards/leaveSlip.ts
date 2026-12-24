import { SWING, SWING_WIDE } from './yards.constants'

/* A colony ship's way off its slip (LB-143, step 9): out along the slip's own line, then round onto the straight leg its launch flies to the edge of the system: the more the two are opposed, the wider it turns, so it never flips where it stands. It bows to one side all the way (BowBook). */

/* A leg from (x, y) along the unit (ux, uy), `len` long. */
export interface Leg {
  x: number
  y: number
  ux: number
  uy: number
  len: number
}

/* Where a ship stands and heads. */
export interface Stand {
  x: number
  y: number
  a: number
}

/* The side, 1 or -1, on which a ship from a slip heading `heading` bows widest clear of its leg. */
export function bowSide(heading: number, leg: Pick<Leg, 'ux' | 'uy'>): number {
  return Math.cos(heading) * leg.uy - Math.sin(heading) * leg.ux < 0 ? -1 : 1
}

/* Where the ship stands at share `u` of its leg, into `out`: on its berth at 0, on the leg from SWING on. */
export function leaveSlip(berth: { x: number; y: number; heading: number; bow: number }, leg: Leg, u: number, out: Stand): void {
  const run = leg.len * SWING
  if (u >= SWING) {
    out.x = leg.x + leg.ux * leg.len * u
    out.y = leg.y + leg.uy * leg.len * u
    out.a = Math.atan2(leg.uy, leg.ux)
    return
  }
  const s = Math.max(0, u) / SWING
  const hx = Math.cos(berth.heading)
  const hy = Math.sin(berth.heading)
  const ox = hx * run
  const oy = hy * run
  const to = s * s * (3 - 2 * s)
  const leave = s * (1 - s) * (1 - s)
  const reach = s * s * (s - 1)
  const dTo = 6 * s * (1 - s)
  const dLeave = (1 - s) * (1 - 3 * s)
  const dReach = s * (3 * s - 2)
  const ex = leg.x + leg.ux * run - berth.x
  const ey = leg.y + leg.uy * run - berth.y
  const wide = ((1 - hx * leg.ux - hy * leg.uy) / 2) ** 2 * berth.bow * run * SWING_WIDE
  const bow = 16 * s * s * (1 - s) * (1 - s) * wide
  const dBow = 32 * s * (1 - s) * (1 - 2 * s) * wide
  out.x = berth.x + ex * to + ox * leave + leg.ux * run * reach - hy * bow
  out.y = berth.y + ey * to + oy * leave + leg.uy * run * reach + hx * bow
  out.a = Math.atan2(ey * dTo + oy * dLeave + leg.uy * run * dReach + hx * dBow, ex * dTo + ox * dLeave + leg.ux * run * dReach - hy * dBow)
}

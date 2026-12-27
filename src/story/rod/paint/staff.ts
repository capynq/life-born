import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { between } from '../../base/tint'
import type { Spot } from '../arcs/arcs'
import { STAFF, VOLT } from '../rod.constants'
import { SHAPE } from './paint.constants'

/* How far each coil is lit, from the lowest up: this is all that tells what light is left. */
export const coilOf = (full: number, k: number): number => clamp(full * SHAPE.coils.length - k)

/* What the rod shows `f` cells from its butt and `s` aside; null: nothing. `from`: where one begins to see it. */
function inkOf(f: number, s: number, full: number, lit: number): RGB | null {
  const { long, coils, coil, coilWide, wood, rim, prong, prongs, thin } = SHAPE
  const side = Math.abs(s)
  for (let k = 0; k < coils.length; k++) {
    const off = Math.abs(f - coils[k])
    if (off < coil && side < coilWide) {
      const on = coilOf(full, k)
      return on > 0.02 ? between(STAFF.dull, side < 0.8 ? VOLT.core : VOLT.own, 0.25 + 0.75 * on) : s < 0 ? STAFF.coil : STAFF.dull
    }
  }
  if (f > long - prongs) {
    const open = prong * Math.sqrt(clamp((f - long + prongs) / 2))
    if (f <= long && Math.abs(side - open) < thin + 0.2) {
      return STAFF.tip
    }
    if (lit > 0.05 && Math.hypot(f - long + 1, s) < 0.6 + lit * 1.2) {
      return VOLT.core
    }
    return f <= long + 0.6 && Math.abs(side - open) < thin + 0.2 + rim ? STAFF.dark : null
  }
  if (f < 0) {
    return null
  }
  if (side < wood) {
    return s < 0.1 ? STAFF.wood : STAFF.shade
  }
  const over = coils.some((k) => Math.abs(f - k) < coil + rim)
  return side < (over ? coilWide : wood) + rim ? STAFF.dark : null
}

export interface Held {
  /* Its butt, and the way its tip points. */
  x: number
  y: number
  turn: number
  full: number
  lit: number
  /* Only from so far up it is seen. */
  from?: number
  a?: number
}

/* The rod on any sheet, as fine as that is; where its tip is comes back. */
export function paintStaff(p: Screen, { x, y, turn, full, lit, from = 0, a = 1 }: Held): Spot {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const tip = { x: x + c * SHAPE.long, y: y + s * SHAPE.long }
  p.spread(Math.min(x, tip.x) - 4, Math.min(y, tip.y) - 4, Math.max(x, tip.x) + 4, Math.max(y, tip.y) + 4, a, (X, Y) => {
    const f = (X - x) * c + (Y - y) * s
    return f < from ? null : inkOf(f, (Y - y) * c - (X - x) * s, full, lit)
  })
  const mid = (SHAPE.coils[1] + 0.5)
  p.glow(x + c * mid, y + s * mid, 9, VOLT.own, 0.3 * full * a, 4)
  if (lit > 0.05) {
    p.glow(tip.x, tip.y, 5 + 11 * lit, VOLT.own, 0.75 * lit * a, 5)
  }
  return tip
}

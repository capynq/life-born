import type { RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Hide } from '../homes.constants'
import { LEGS } from './body.constants'

export interface Drifting { hide: Hide; sole: number; out: number; t: number; lit(x: number, y: number): boolean }

/* His legs, as they drift out from behind the thing: bent at the knee, each with its boot, and white where the light falls on them. */
export function paintLegs(s: Screen, X: number, Y: number, { hide: { x, out: side }, sole, out, t, lit }: Drifting): void {
  const long = Math.round(LEGS.long * out)
  if (long < 1) {
    return
  }
  const put = (i: number, y: number, c: { lit: RGB; dark: RGB }): void => {
    const at = x + side * (LEGS.from + i)
    s.ink(X + at, Y + y, lit(at, y) ? c.lit : c.dark)
  }
  LEGS.each.forEach(({ y, less, up }, k) => {
    const n = long - less
    const bobs = Math.sin(t * 1.4 + k * 2) * 0.8
    const row = (i: number): number => Math.round(sole + y - up * out * (i / LEGS.long) + bobs * (i / LEGS.long))
    for (let i = 0; i < n; i++) {
      put(i, row(i), LEGS.suit)
      put(i, row(i) + 1, LEGS.under)
    }
    if (n > LEGS.boot) {
      for (let j = -1; j <= 2; j++) {
        put(n, row(n) + j, LEGS.boots)
        put(n + 1, row(n) + j, LEGS.boots)
      }
    }
  })
}

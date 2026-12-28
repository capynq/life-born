import { clamp, hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { LID } from '../husk.constants'
import { BREATH, RUNG } from './look.constants'

/* The way down as it is seen from the hull: light on the first rungs, and cold dust that rises out of it. */
export function paintBreath(s: Screen, X: number, Y: number, a: number, t: number): void {
  const x1 = X + LID.x1
  for (let k = 0; k < RUNG.many; k++) {
    const y = Y + LID.y0 + RUNG.first + k * RUNG.apart
    const lit = a * RUNG.a * (1 - k / RUNG.many)
    for (let x = x1 - RUNG.from; x <= x1 - RUNG.to; x++) {
      const rail = x === x1 - RUNG.from || x === x1 - RUNG.to
      s.ink(x, y, RUNG.c, lit)
      for (let j = 1; rail && j < RUNG.apart; j++) {
        s.ink(x, y + j, RUNG.c, lit * RUNG.rails)
      }
    }
  }
  const [w, middle] = [LID.x1 - LID.x0, X + (LID.x0 + LID.x1) / 2]
  for (let n = 0; n < BREATH.many; n++) {
    const pace = 0.7 + hash(n, BREATH.salt) * 0.6
    const f = (hash(n, BREATH.salt + 1) + (t * BREATH.rises * pace) / BREATH.high) % 1
    const wide = (w / 2 - BREATH.off) * (1 + f * BREATH.spreads)
    const x = middle + (hash(n, BREATH.salt + 2) * 2 - 1) * wide + Math.sin(t * BREATH.slow + n * 2.4) * BREATH.sways * f
    const y = Y + LID.y0 + BREATH.under - f * BREATH.high
    const shows = clamp(f * 5) * clamp((1 - f) * 2) * a
    const [i, j] = [Math.floor(x), Math.floor(y)]
    s.ink(i, j, BREATH.c, shows * BREATH.a)
    if (n % 3 === 0) {
      s.ink(i + 1, j, BREATH.c, shows * BREATH.a * 0.5)
      s.ink(i, j - 1, BREATH.c, shows * BREATH.a * 0.5)
    }
  }
}

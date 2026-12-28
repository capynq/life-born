import { clamp, mix } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Flight } from '../../flight/flight'
import { HERS, WAKE } from './whole.constants'

interface Mark {
  x: number
  y: number
  t: number
  /* How strongly her engine burned there. */
  a: number
}

/* From so far out she moves by a cell or two: the way she has just flown stands behind her for a while, and her fire is long enough to be seen. */
export class Wake {
  private readonly marks: Mark[] = []

  constructor(private readonly flight: Flight) {}

  step(): void {
    const { marks, flight: { ship, t } } = this
    const last = marks.at(-1)
    if (last !== undefined && Math.hypot(ship.x - last.x, ship.y - last.y) > WAKE.lost) {
      marks.length = 0
    }
    if (last === undefined || Math.hypot(ship.x - last.x, ship.y - last.y) > WAKE.apart) {
      marks.push({ x: ship.x, y: ship.y, t, a: Math.max(WAKE.least, ship.main.x) })
    }
    while (marks.length > WAKE.most || (marks.length > 0 && t - marks[0].t > WAKE.lasts)) {
      marks.shift()
    }
  }

  /* `x`, `y`: where she is drawn; `a`: how much of that view is there. */
  paint(s: Screen, x: number, y: number, a: number): void {
    const { marks, flight: { lens, ship, t } } = this
    for (const k of marks) {
      const off = lens.aside(k.x, k.y)
      const [i, j] = [lens.x(k.x) + off.x, lens.y(k.y) + off.y]
      if (Math.hypot(i - x, j - y) > HERS.r + 2) {
        s.ink(Math.round(i), Math.round(j), HERS.c, a * k.a * WAKE.a * (1 - (t - k.t) / WAKE.lasts))
      }
    }
    const [main, burn] = [clamp(ship.main.x), clamp(ship.boost.x)]
    const long = main * mix(WAKE.fire, WAKE.burn, burn)
    const [c, n] = [Math.cos(ship.heading), Math.sin(ship.heading)]
    for (let k = 0; k < long; k++) {
      const f = k / long
      const wide = Math.round((1 - f) * (1 + burn))
      for (let w = -wide; w <= wide; w++) {
        const d = HERS.r + 2 + k
        s.add(x - c * d - n * w, y - n * d + c * w, 255, mix(214, 96, f), mix(150, 40, f), a * (1 - f * 0.8))
      }
    }
  }
}

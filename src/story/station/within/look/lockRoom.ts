import type { RGB } from '../../../base/math'
import { BRASS, FRAME, RAIL, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, drum, flat } from '../../look/shapes'
import { WHITE, type Dyes } from '../../look/yard/inks'
import { GAUGE, SIGNAL } from '../../lock/lock.constants'
import { INNER, LOCK, LOCK_STEPS, MOUTH } from '../../plans/yardRooms.constants'
import { cutOf, frameOf, wall } from './walls'

const DARK: RGB = [18, 22, 34]

/* The tunnel behind the mouth, the steps down from it, and the walls of the lock with all that lets air in and out. */
export function* layLock(p: Plate, dyes: Dyes): Generator<void> {
  drum(p, MOUTH.x0, MOUTH.x1, -24, 13, 13, (x) => ((x + 80) % 7 < 2 ? FRAME[1] : FRAME[2]))
  yield* wall(p, LOCK, { hoop: 17, dado: -6, dyes, salt: 61 })
  LOCK_STEPS.forEach(([x, y], n) => {
    const to = LOCK_STEPS[n + 1]?.[0] ?? LOCK.x1
    flat(p, { x0: x, y0: y, x1: to, y1: LOCK.y1 }, (i, j) => (j < y + 2 ? RAIL : (i + j) % 6 === 0 ? SEAM : FRAME[1]), 0, -0.2)
  })
  for (const x of [-52, -38, -24, -10]) {
    flat(p, { x0: x, y0: 16, x1: x + 9, y1: 26 }, (_, j) => (j % 3 === 0 ? DARK : FRAME[0]))
  }
  yield
  for (const [y, c] of [[-27, BRASS[2]], [-24, dyes.mid]] as const) {
    drum(p, LOCK.x0, LOCK.x1, y, 1.5, 1.5, (x) => ((x + 80) % 13 < 2 ? FRAME[3] : c))
  }
  for (const x of [-45, -21]) {
    flat(p, { x0: x, y0: -30, x1: x + 5, y1: -28 }, () => DARK)
  }
  ball(p, GAUGE.x, GAUGE.y, GAUGE.r + 2, () => FRAME[3])
  ball(p, GAUGE.x, GAUGE.y, GAUGE.r, () => WHITE[0])
  ball(p, SIGNAL.x, SIGNAL.y, 3, () => FRAME[3])
  for (const x of [-50, -30]) {
    bar(p, x, -19, x + 11, -19, 2, RAIL)
  }
  frameOf(p, INNER, FRAME[0])
  cutOf(p)
  yield
}

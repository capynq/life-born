import { BALL, DOCK, ROD } from '../../plans/relay.constants'
import { FRAME, PLATE } from '../look.constants'
import { claws, girder, mouth, porthole, rail, sail, skinOf, whole } from '../parts'
import type { Plate } from '../plate'
import { ball, bar, cord, drum } from '../shapes'

/* What called home: a long rod, thinner and thinner, and a frayed cord where its tip was. */
function rod(p: Plate): void {
  const { x0, y0, x1, y1, wide, across } = ROD
  bar(p, x0, y0, x1, y1, wide, PLATE[2])
  for (const [x, h] of across) {
    const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    bar(p, x, y - h, x + 1, y + h, 2, PLATE[1])
  }
  cord(p, [[212, -9], [218, -4], [217, 5], [225, 11]], FRAME[2])
}

export function* layFrame(p: Plate): Generator<void> {
  sail(p, { x: 36, y: -62, a: [0.97, 0.18], b: [0.12, -0.98], wide: 49, high: 91, salt: 4, lost: 0.1 })
  yield
  sail(p, { x: 44, y: 150, a: [0.97, 0.18], b: [0.12, -0.98], wide: 49, high: 91, salt: 29, lost: 0.34 })
  yield
  bar(p, 60, -36, 72, -152, 4, FRAME[2])
  bar(p, 60, 36, 64, 66, 5, FRAME[2])
  /* The hook the tip hangs by. */
  bar(p, 72, -152, 80, -160, 2, FRAME[2])
  rod(p)
  girder(p, -152, 8, 14, 10, 16)
  claws(p, DOCK.x, DOCK.sole)
}

export function* layShell(p: Plate): Generator<void> {
  drum(p, 84, 104, 0, 24, 13, skinOf(10, 24, 12, whole))
  drum(p, 82, 86, 0, 26, 26, () => FRAME[2])
  ball(p, BALL.x, BALL.y, BALL.r, skinOf(17, BALL.r, 33, whole))
  yield
  porthole(p, 54, -8, 10)
  porthole(p, 72, 9, 4)
  porthole(p, 27, -20, 4)
}

export function layTrim(p: Plate): void {
  mouth(p, -10, 14, -11)
  rail(p, 32, 58, -47)
}

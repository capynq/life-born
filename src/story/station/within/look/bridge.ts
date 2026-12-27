import { hash, type RGB } from '../../../base/math'
import { BRASS, CLOTH, FRAME, PANE as DARK, RAIL, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, drum, flat } from '../../look/shapes'
import { WHITE, type Dyes } from '../../look/yard/inks'
import { BRIDGE_ROOM, FLOOR, PANE } from '../../plans/yardRooms.constants'
import { PLACES } from '../places.constants'
import { SPOTS } from '../rooms.constants'
import { hole } from './living'
import { cutOf, floorOf, frameOf, wall } from './walls'

/* The bridge: the great round window on a world, a bench before it, the wheel that turns it, a pipe that has seen years, and the desk they lead it all from. */
export function* layBridge(p: Plate, dyes: Dyes): Generator<void> {
  yield* wall(p, BRIDGE_ROOM, { hoop: 58, dado: 24, dyes, salt: 47 })
  const { x, y, r } = PANE
  ball(p, x, y, r + 6, (i, j) => {
    const at = Math.floor(((Math.atan2(j - y, i - x) + 7) * 24) / 6.283)
    return Math.hypot(i - x, j - y) > r + 4 ? FRAME[1] : at % 3 === 0 ? BRASS[2] : FRAME[3]
  })
  hole(p, x, y, r)
  yield
  pipes(p)
  bench(p, dyes)
  yield
  wheelFoot(p)
  desk(p, dyes)
  yield
  for (const at of SPOTS) {
    flat(p, { x0: at.x - 6, y0: BRIDGE_ROOM.y0, x1: at.x + 6, y1: at.y + 2 }, (_, j) => (j > at.y - 1 ? [255, 236, 190] : FRAME[1]))
  }
  floorOf(p, BRIDGE_ROOM.x0, BRIDGE_ROOM.x1, FLOOR)
  frameOf(p, { x0: 237, y0: 20, x1: 240, y1: FLOOR }, FRAME[1])
  cutOf(p)
  yield
}

function pipes(p: Plate): void {
  const { x } = PLACES.pipe
  for (const [i, c, wide] of [[x - 7, BRASS[1], 3], [x, FRAME[3], 6], [x + 7, BRASS[2], 3]] as const) {
    bar(p, i, BRIDGE_ROOM.y0, i, FLOOR - 2, wide, c)
  }
  for (const j of [-30, 0, 32]) {
    flat(p, { x0: x - 10, y0: j, x1: x + 10, y1: j + 3 }, () => FRAME[1])
  }
  ball(p, x - 7, -14, 3, () => RAIL)
}

/* Long and low, so that two can sit there and look out. */
function bench(p: Plate, dyes: Dyes): void {
  const { x0, x1, y } = PLACES.bench
  flat(p, { x0, y0: y, x1, y1: y + 4 }, (i) => ((i - x0) % 12 === 0 ? SEAM : i % 24 < 12 ? dyes.fill : dyes.mid), 0, -0.6)
  for (const i of [x0 + 4, x1 - 5]) {
    bar(p, i, y + 4, i, FLOOR - 2, 2, FRAME[2])
  }
}

function wheelFoot(p: Plate): void {
  const { x, y } = PLACES.wheel
  bar(p, x, y, x, FLOOR - 2, 4, FRAME[2])
  flat(p, { x0: x - 6, y0: FLOOR - 5, x1: x + 6, y1: FLOOR - 2 }, () => FRAME[1])
}

/* The desk with its glasses, and a soft chair before it. */
function desk(p: Plate, dyes: Dyes): void {
  const { chair } = PLACES
  flat(p, { x0: 390, y0: 26, x1: 412, y1: FLOOR }, (i, j) => (j < 28 ? WHITE[2] : (i - 390) % 11 === 0 ? SEAM : FRAME[1]), 0, -0.2)
  for (const [x, y, w, h] of [[393, 6, 17, 14], [396, -16, 14, 12], [380, -14, 12, 10]] as const) {
    flat(p, { x0: x - 1, y0: y - 1, x1: x + w + 1, y1: y + h + 1 }, () => FRAME[0])
    flat(p, { x0: x, y0: y, x1: x + w, y1: y + h }, () => DARK[1])
  }
  flat(p, { x0: chair.x - 6, y0: 34, x1: chair.x + 5, y1: 38 }, () => CLOTH[2], 0, -0.6)
  flat(p, { x0: chair.x - 8, y0: 18, x1: chair.x - 5, y1: 38 }, () => dyes.fill, -0.4)
  bar(p, chair.x, 38, chair.x, FLOOR - 2, 3, FRAME[2])
  for (let k = 0; k < 6; k++) {
    const c: RGB = hash(k, 5) > 0.5 ? RAIL : WHITE[2]
    p.put(393 + k * 3, 25, c)
  }
  drum(p, 400, 408, 24, 2, 2, () => dyes.pale)
}

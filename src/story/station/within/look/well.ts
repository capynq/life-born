import type { RGB } from '../../../base/math'
import { FRAME, RAIL, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, flat } from '../../look/shapes'
import { WHITE, type Dyes } from '../../look/yard/inks'
import { FLOOR, WELL } from '../../plans/yardRooms.constants'
import { RINGS } from '../rooms.constants'
import { cutOf, floorOf, frameOf, wall } from './walls'

const BULB: RGB = [226, 240, 255]

/* The well in the middle of the house, where nothing weighs anything: soft walls, rings of light, a ladder for those who are in no hurry, and the lid of the deck over it. */
export function* layWell(p: Plate, dyes: Dyes): Generator<void> {
  const { x0, x1, y0 } = WELL
  yield* wall(p, WELL, { hoop: 200, dado: FLOOR, dyes, salt: 33 })
  for (let y = y0 + 8, n = 0; y < FLOOR - 8; y += 15, n++) {
    for (const [a, b] of [[x0 + 9, x0 + 24], [x0 + 26, x0 + 41]] as const) {
      flat(p, { x0: a, y0: y, x1: b, y1: y + 13 }, (i, j) => ((i - a) % 14 === 7 && (j - y) % 12 === 6 ? SEAM : n % 3 === 1 ? dyes.mid : [116, 112, 122]))
    }
  }
  yield
  for (const y of RINGS) {
    flat(p, { x0, y0: y - 2, x1, y1: y + 2 }, (_, j) => (j === y || j === y - 1 ? BULB : FRAME[2]))
  }
  for (const x of [x1 - 9, x1 - 3]) {
    bar(p, x, y0, x, FLOOR, 1, RAIL)
  }
  for (let y = y0 + 4; y < FLOOR; y += 6) {
    bar(p, x1 - 9, y, x1 - 3, y, 1, RAIL)
  }
  ball(p, 208, y0 + 1, 15, (_, j) => (j > y0 + 12 ? RAIL : WHITE[0]))
  bar(p, 201, y0 + 6, 215, y0 + 6, 2, FRAME[0])
  yield
  floorOf(p, x0, x1, FLOOR)
  for (const x of [180, 234]) {
    frameOf(p, { x0: x, y0: 20, x1: x + 6, y1: FLOOR }, FRAME[1])
  }
  cutOf(p)
  yield
}

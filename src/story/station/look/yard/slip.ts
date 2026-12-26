import { hash } from '../../../base/math'
import { SLIP } from '../../plans/yard.constants'
import type { Make } from '../../ships/make'
import { PILE } from '../../yard/yard.constants'
import { FRAME, PLATE, RAIL } from '../look.constants'
import type { Plate } from '../plate'
import { shadeOf } from '../shapes'
import { barIn, flatIn, touches, trussIn } from './clip'
import { DARKS, WHITE } from './inks'

/* The slip is a cage: its far side, seen through the ribs. */
export function layFarSide(p: Plate): void {
  const inks = [DARKS[0], DARKS[1]] as const
  const [dx, dy] = [34, -22]
  for (const x of SLIP.posts) {
    trussIn(p, { x0: x + dx, y0: SLIP.up + 12 + dy, x1: x + dx, y1: SLIP.down - 12 + dy, wide: 18, step: 26, rail: 3, inks })
  }
  trussIn(p, { x0: SLIP.from, y0: SLIP.up + dy, x1: SLIP.to + dx, y1: SLIP.up + dy, wide: 20, step: 34, rail: 3, inks })
  trussIn(p, { x0: SLIP.low, y0: SLIP.down + dy, x1: SLIP.to + dx, y1: SLIP.down + dy, wide: 20, step: 34, rail: 3, inks })
}

/* Its near side, over the ship: posts, two long ways and the feet she stands on. */
export function layNearSide(p: Plate): void {
  const inks = [FRAME[1], FRAME[2]] as const
  for (const x of SLIP.posts) {
    trussIn(p, { x0: x, y0: SLIP.up + 12, x1: x, y1: SLIP.down - 12, wide: 24, step: 26, rail: 5, inks })
  }
  trussIn(p, { x0: SLIP.from, y0: SLIP.up, x1: SLIP.to, y1: SLIP.up, wide: SLIP.half * 2, step: 34, rail: 6, inks })
  trussIn(p, { x0: SLIP.low, y0: SLIP.down, x1: SLIP.to, y1: SLIP.down, wide: SLIP.half * 2, step: 34, rail: 6, inks })
  for (const x of SLIP.posts) {
    for (const y of [SLIP.up, SLIP.down]) {
      flatIn(p, { x0: x - 19, y0: y - 19, x1: x + 19, y1: y + 19 }, (i, j) => ((i + j + 9000) % 38 < 2 ? FRAME[1] : shadeOf(PLATE, x + y, 3)))
    }
  }
}

/* What she lies on: posts that end behind her, and the shoes that hold her. */
export function layPosts(p: Plate, { feet }: Make): void {
  for (const { x, y } of feet) {
    barIn(p, x, SLIP.down - SLIP.half, x, y + 4, 5, FRAME[1])
  }
}
export function layShoes(p: Plate, { feet }: Make): void {
  for (const { x, y } of feet) {
    flatIn(p, { x0: x - 22, y0: y - 1, x1: x + 22, y1: y + 6 }, (i) => (hash(i, 3) > 0.9 ? FRAME[1] : RAIL), 0, -0.5)
  }
}

/* The stack on the bridge: new plates, one on another, none quite over the next. */
export function layPile(p: Plate): void {
  const { x, y, wide, high } = PILE
  if (!touches(p, x - wide, y - high, x + wide, y, 4)) {
    return
  }
  for (let k = 0; k * 3 < high; k++) {
    const [at, foot] = [x + Math.round((hash(k, 41) - 0.5) * 5), y - k * 3]
    flatIn(p, { x0: at - wide, y0: foot - 3, x1: at + wide, y1: foot }, (i, j) => (j < foot - 2 ? WHITE[3] : j < foot - 1 ? shadeOf(WHITE, 7 + Math.floor(i / 11), 5) : FRAME[2]), 0, -0.6)
  }
  for (const side of [-1, 1]) {
    barIn(p, x + side * (wide + 4), y - high - 4, x + side * (wide + 4), y, 2, RAIL)
  }
}

import { hash } from '../../../base/math'
import { BALL, CALLS, DOORS, ROOMS } from '../../plans/relay.constants'
import { rim } from '../cut'
import { BRASS, CLOTH, FRAME, PANE, PAPER, PLATE, RAIL, SEAM, STAINED, WALL } from '../look.constants'
import type { Plate } from '../plate'
import { ball, bar, cord, drum, flat, shadeOf } from '../shapes'

const [ROOM] = ROOMS
const { round, y1: FLOOR } = ROOM

/* The far side of the ball, hollow toward us: ribs that meet above and below, and hoops across them. */
function back(p: Plate): void {
  const { x, y, r } = round
  ball(p, x, y, r, (i, j) => {
    if (j >= FLOOR) {
      return null
    }
    const [u, v] = [(i + 0.5 - x) / r, (j + 0.5 - y) / r]
    const wide = Math.sqrt(Math.max(0.01, 1 - v * v))
    const rib = Math.abs(((Math.asin(Math.max(-1, Math.min(1, u / wide))) + 3.14) * 2.2) % 1)
    const hoop = Math.abs(((Math.asin(v) + 3.14) * 1.6) % 1)
    const n = Math.floor((u / wide + 2) * 4) + Math.floor((v + 2) * 3) * 31
    return rib < 0.1 ? FRAME[2] : hoop < 0.05 ? SEAM : shadeOf(WALL, n, 41)
  })
  /* It leans the other way than a ball seen from without. */
  for (let j = -r; j < FLOOR - y; j++) {
    for (let i = -r; i <= r; i++) {
      const o = p.at(x + i, y + j)
      if (o >= 0 && p.there[o] === 1) {
        p.lean[o * 3] *= -0.8
        p.lean[o * 3 + 1] *= -0.8
      }
    }
  }
}

function floor(p: Plate): void {
  const { x, r } = round
  const half = Math.floor(Math.sqrt(r * r - FLOOR * FLOOR))
  flat(p, { x0: x - half, y0: FLOOR - 2, x1: x + half, y1: FLOOR }, (i) => (i % 8 < 1 ? FRAME[0] : FRAME[3]), 0, -0.6)
}

/* What holds the glass: a ring on the wall with a bolt to each side, and three claws. The glass itself is painted as it is. */
function claws(p: Plate): void {
  const { x, y, r } = CALLS.glass
  for (const side of [-1, 1]) {
    bar(p, x + side * (r + 1), y, x + side * (r + 5), y, 3, FRAME[1])
    flat(p, { x0: x + side * (r + 5) - 2, y0: y - 4, x1: x + side * (r + 5) + 2, y1: y + 5 }, () => FRAME[2])
  }
  ball(p, x, y, r + 2, (i, j) => (Math.hypot(i - x, j - y) > r ? BRASS[1] : null))
  for (const a of [0.5, 2.6, 4.71]) {
    bar(p, x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2), x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2), 2, BRASS[3])
  }
}

/* The bag he slept in, slung in a corner over the door. */
function hammock(p: Plate): void {
  for (let k = 0; k < 5; k++) {
    cord(p, [[13, -17], [19, -11 + k], [26, -12 + k], [31, -22]], k === 0 ? CLOTH[3] : CLOTH[1 + (k % 2)])
  }
}

/* What he drew here: his ship, and far off a small round thing it goes to. */
function drawn(p: Plate): void {
  flat(p, { x0: 60, y0: -17, x1: 77, y1: -5 }, () => PAPER)
  bar(p, 63, -9, 67, -12, 3, STAINED[2])
  p.put(69, -13, PLATE[1])
  for (let k = 0; k < 3; k++) {
    p.put(70 + k * 1.5, -13 - k * 0.4, FRAME[1])
  }
  ball(p, 74, -14, 1.5, () => PANE[3])
}

/* Where he listened: a box with one dead eye on the wall, and what he held to his ear. */
function desk(p: Plate): void {
  flat(p, { x0: 74, y0: 2, x1: 82, y1: 14 }, (x, y) => (y < 4 ? FRAME[3] : (x + y) % 5 === 0 && y < 8 ? SEAM : FRAME[1]))
  ball(p, 78, 10, 2.5, () => PANE[1])
  cord(p, [[77, 14], [74, 18], [76, 21]], FRAME[2])
  bar(p, 73, 21, 76, 21, 3, STAINED[2])
}

/* Hooks by the door, and boots that were left. */
function door(p: Plate): void {
  bar(p, 21, -5, 21, 4, 1, RAIL)
  for (const k of [0, 1]) {
    flat(p, { x0: 21 + k * 6, y0: 19 + Math.floor(hash(k, 3)), x1: 25 + k * 6, y1: 24 }, (_, y) => (y > 21 ? FRAME[0] : PAPER))
  }
}

export function* layRooms(p: Plate): Generator<void> {
  ball(p, BALL.x, BALL.y, BALL.r, (_, y) => (y >= FLOOR ? shadeOf(PLATE, Math.floor(y / 5), 12) : null))
  drum(p, -10, 18, -11, 14, 14, (x) => (x % 5 === 0 ? SEAM : FRAME[1]))
  yield
  back(p)
  yield
  for (const part of [floor, drawn, desk, claws, hammock, door]) {
    part(p)
  }
  rim(p, { rooms: ROOMS, doors: DOORS })
}

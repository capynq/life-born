import { hash, mix, type RGB } from '../../../base/math'
import { rim } from '../../look/cut'
import { FRAME, PANE as DARKS, PAPER, RAIL, SEAM, STAINED, WALL } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { bar, cord, flat, lumps, shadeOf } from '../../look/shapes'
import { BRIDGE_ROOM, FLOOR, LIVING, WELL } from '../../plans/yardRooms.constants'
import type { ShipLook } from '../../ships/make'
import { layBridge } from '../../within/look/bridge'
import { layLiving } from '../../within/look/living'
import { layLock } from '../../within/look/lockRoom'
import { floorOf, wall } from '../../within/look/walls'
import { layWell } from '../../within/look/well'
import { DOORS, GATE, HATCH, HEAD, HOLD, LID, SEEN } from '../husk.constants'

type Dyes = ShipLook['dyes']
const DIRT: RGB = [58, 52, 58]
/* No lamp burns there, so what shone is glass and dust. */
const SHONE = 200
/* What once was green, by so much more than it was anything else. */
const GREEN = 18
const DRIED: RGB = [112, 84, 52]

/* The same rooms as in a yard that lives, long after. */
export function* layInside(p: Plate, { dyes, sign }: ShipLook): Generator<void> {
  yield* layLock(p, dyes)
  yield* layLiving(p, dyes, sign)
  yield* layWell(p, dyes)
  yield* layBridge(p, dyes)
  yield* head(p, dyes)
  yield* hold(p, dyes)
  yield* years(p)
  lockers(p)
  litter(p)
  rim(p, { rooms: SEEN, doors: DOORS })
  yield
}

/* The shaft goes on up, its lid gone. */
function* head(p: Plate, dyes: Dyes): Generator<void> {
  const { x0, y0, x1, y1 } = HEAD
  yield* wall(p, { x0, y0: LID.y0, x1, y1: y1 + 14 }, { hoop: 200, dado: FLOOR, dyes, salt: 35 })
  for (let y = y0 + 6; y < y1 + 10; y += 22) {
    flat(p, { x0, y0: y, x1, y1: y + 3 }, (_, j) => (j === y ? FRAME[3] : FRAME[1]), 0, -0.4)
  }
  for (const x of [x1 - 9, x1 - 3]) {
    bar(p, x, LID.y0 + 4, x, y1 + 14, 1, RAIL)
  }
  for (let y = LID.y0 + 6; y < y1 + 14; y += 6) {
    bar(p, x1 - 9, y, x1 - 3, y, 1, RAIL)
  }
  yield
}

/* Where freight came in: a shelf, straps, and two doors with stripes. */
function* hold(p: Plate, dyes: Dyes): Generator<void> {
  yield* wall(p, HOLD, { hoop: 17, dado: 22, dyes, salt: 61 })
  for (const { x0, y0, x1, y1 } of [GATE, HATCH]) {
    flat(p, { x0, y0, x1, y1 }, (x, y) => (x === x0 || x === x1 - 1 ? FRAME[3] : (x + y + 90) % 8 < 3 ? RAIL : FRAME[0]))
  }
  flat(p, { x0: HOLD.x1 - 18, y0: 38, x1: HOLD.x1 - 2, y1: FLOOR }, (x, y) => (y < 40 ? FRAME[3] : (x - HOLD.x1) % 7 === 0 ? SEAM : FRAME[1]), 0, -0.4)
  cord(p, [[HOLD.x0 + 5, HOLD.y0 + 2], [HOLD.x0 + 9, 10], [HOLD.x0 + 6, 19], [HOLD.x0 + 11, 25]], FRAME[3])
  floorOf(p, GATE.x0, HATCH.x1, FLOOR)
  yield
}

/* Dust on everything, and damp that came through the walls once. */
function* years(p: Plate): Generator<void> {
  const { left, top, w, h } = p.box
  for (let o = 0; o < w * h; o++) {
    if (p.there[o] === 1) {
      const [x, y] = [left + (o % w), top + Math.floor(o / w)]
      const [r, g, b] = p.ink.subarray(o * 3, o * 3 + 3)
      if (g > r + GREEN && g > b + GREEN) {
        p.tint(x, y, DRIED, 0.85)
      }
      const bright = Math.max(p.ink[o * 3], p.ink[o * 3 + 1]) > SHONE
      const wet = lumps(x, y * 0.5, 18, 87)
      p.tint(x, y, DIRT, bright ? 0.55 : 0.32)
      if (wet > 0.7) {
        p.tint(x, y, STAINED[1], mix(0.15, 0.55, Math.min(1, (wet - 0.7) * 4)))
      }
    }
    if (o % (w * 60) === 0) {
      yield
    }
  }
  yield
}

/* Lockers along the bridge, their doors open and next to nothing left in them. */
function lockers(p: Plate): void {
  for (const [n, x] of [340, 361].entries()) {
    const [y0, y1] = [6, FLOOR - 2]
    flat(p, { x0: x, y0, x1: x + 11, y1 }, (i, j) => (i === x || i === x + 10 || j === y0 ? FRAME[2] : j === y0 + 12 ? FRAME[1] : DARKS[0]))
    flat(p, { x0: x + 11, y0: y0 + n, x1: x + 16, y1: y1 + n - 2 }, (i, j) => (i === x + 15 ? FRAME[3] : (j - y0) % 9 < 2 && j < 20 ? SEAM : shadeOf(WALL, n, 9)), 0.7)
    if (n === 0) {
      cord(p, [[x + 5, y0 + 13], [x + 7, y0 + 20], [x + 4, y0 + 27]], PAPER)
    }
  }
}

/* What came down when it was still turning. */
function litter(p: Plate): void {
  for (const [a, b] of [[LIVING.x0 + 54, LIVING.x1], [WELL.x0, WELL.x1], [BRIDGE_ROOM.x0, BRIDGE_ROOM.x1]] as const) {
    for (let x = a + 3; x < b - 4; x += 5 + Math.floor(hash(x, 95) * 13)) {
      const wide = 2 + Math.floor(hash(x, 96) * 5)
      const high = 1 + Math.floor(hash(x, 97) * 2)
      flat(p, { x0: x, y0: FLOOR - 2 - high, x1: x + wide, y1: FLOOR - 2 }, () => [PAPER, FRAME[3], STAINED[2], WALL[1]][Math.floor(hash(x, 98) * 4)], 0.3, -0.6)
    }
  }
}

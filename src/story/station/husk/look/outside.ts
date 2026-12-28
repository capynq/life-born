import { hash, TAU } from '../../../base/math'
import { FRAME, PANE as DARKS, RAIL, SEAM, WALL } from '../../look/look.constants'
import { sail } from '../../look/parts'
import { Plate } from '../../look/plate'
import { bar, cord } from '../../look/shapes'
import { barIn, flatIn, trussIn } from '../../look/yard/clip'
import { CRANE_BOX, layCrane } from '../../look/yard/crane'
import { layAbout, layDoor, layHouse, laySteps } from '../../look/yard/house'
import { layFarSide, layNearSide, layPosts, layShoes } from '../../look/yard/slip'
import { DOCK, SHAFT, SLIP } from '../../plans/yard.constants'
import { PANE, PORTHOLE } from '../../plans/yardRooms.constants'
import type { ShipLook } from '../../ships/make'
import { BELT, CRANE, HATCH, LID, MAST, SHELL, SILL, TORN } from '../husk.constants'
import { age, bare } from './age'
import { RUNG } from './look.constants'

const STEEL = [FRAME[1], FRAME[2]] as const
/* Above the roof of the house nothing stands as it did. */
const ROOF = { y: SHAFT.top - 16, to: SLIP.from - 6 } as const
const WINDOWS = [PANE, PORTHOLE] as const

/* All of the dead yard as it hangs there: what it was, then what the years made of it. */
export function* layOutside(p: Plate, { make, hull, dyes, sign }: ShipLook): Generator<void> {
  yield* make.settles()
  layFarSide(p)
  yield* layAbout(p, dyes)
  for (let y = p.box.top; y < ROOF.y; y++) {
    for (let x = p.box.left; x < ROOF.to; x++) {
      p.cut(x, y)
    }
  }
  sail(p, { x: 262, y: -276, a: [0.97, 0.2], b: [0.13, -0.98], wide: 96, high: 84, salt: 7, lost: 0.5 })
  trussIn(p, { ...MAST, wide: 9, step: 14, rail: 2, inks: STEEL })
  yield
  layPosts(p, make)
  yield* make.lay(p, hull)
  layShoes(p, make)
  layNearSide(p)
  yield* crane(p, dyes)
  laySteps(p)
  layDoor(p, dyes)
  yield* layHouse(p, dyes, sign)
  freight(p)
  belt(p)
  torn(p)
  yield* age(p)
  bare(p)
  dead(p)
  lid(p)
  for (const { x, y, r } of WINDOWS) {
    round(x, y, r, (i, j) => p.cut(i, j))
  }
  yield
}

/* With its wall shut there is dark glass where one looks out within. */
export function* layShut(p: Plate): Generator<void> {
  for (const { x, y, r } of WINDOWS) {
    round(x, y, r, (i, j) => {
      const d = Math.hypot(i - x, j - y)
      const pane = Math.abs(i - x) < 1 || Math.abs(j - y) < 1
      p.put(i, j, d > r - 2 ? SEAM : pane ? FRAME[2] : DARKS[(i + j + 900) % 23 < 5 ? 2 : 1], (i - x) / r / 2, (j - y) / r / 2, 0.8)
    })
  }
  yield
}

function round(x: number, y: number, r: number, does: (i: number, j: number) => void): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r) {
        does(x + i, y + j)
      }
    }
  }
}

/* The crane stopped where it was, one rib of the ship still on its cord. */
function* crane(p: Plate, dyes: ShipLook['dyes']): Generator<void> {
  const own = new Plate(CRANE_BOX)
  yield* layCrane(own, dyes)
  const { left, top, w, h } = CRANE_BOX
  for (let o = 0; o < w * h; o++) {
    if (own.there[o] === 1) {
      const [nx, ny, nz] = own.lean.subarray(o * 3, o * 3 + 3)
      p.put(CRANE.x + left + (o % w), top + Math.floor(o / w), [own.ink[o * 3], own.ink[o * 3 + 1], own.ink[o * 3 + 2]], nx, ny, nz)
    }
  }
  const x = CRANE.x + CRANE.reach
  const { y, r } = CRANE.rib
  barIn(p, x, -386, x + 3, y - r + 4, 1, FRAME[3])
  for (let k = 0; k < 90; k++) {
    const a = -TAU * 0.29 + (k / 90) * TAU * 0.46
    const [cx, cy] = [x - r * 0.5 + Math.cos(a) * r, y + Math.sin(a) * r]
    flatIn(p, { x0: cx - 4, y0: cy - 4, x1: cx + 4, y1: cy + 4 }, (i, j) => (Math.hypot(i - cx, j - cy) > 4 ? null : k % 11 === 0 ? FRAME[1] : FRAME[3]), 0.2, -0.4)
  }
  yield
}

/* The small lock for freight at the end of the bridge, its hatch, and a sill before that. */
function freight(p: Plate): void {
  const { x0, y0, x1, y1 } = SHELL
  flatIn(p, SHELL, (x, y) => (x < x0 + 2 || x > x1 - 3 || y < y0 + 2 || y > y1 - 3 ? FRAME[2] : (x - x0) % 16 === 9 || (y - y0) % 20 === 13 ? SEAM : WALL[2 + ((x + y + 900) % 3 === 0 ? 1 : 0)]), 0, -0.1)
  flatIn(p, { ...HATCH, x0: HATCH.x0 - 2, y0: HATCH.y0 - 4, y1: HATCH.y1 + 4 }, (_, y) => ((y + 90) % 8 < 4 ? RAIL : FRAME[0]), 0.4)
  flatIn(p, SILL, (x, y) => (y > SILL.y0 + 3 ? FRAME[1] : (x - SILL.x0) % 12 < 7 ? RAIL : FRAME[0]), 0, -0.7)
  barIn(p, SILL.x0, y1 + 8, SILL.x1 - 4, SILL.y1, 2, FRAME[2])
}

/* The conveyor on the bridge stands still, its last plates never taken off. */
function belt(p: Plate): void {
  const { x0, x1, y, plates } = BELT
  flatIn(p, { x0, y0: y - 4, x1, y1: y + 2 }, (x, j) => (j < y - 2 ? DARKS[1] : (x - x0) % 9 < 4 ? FRAME[3] : FRAME[0]), 0, -0.5)
  for (const [x, up] of plates) {
    trussIn(p, { x0: x - 15, y0: y - 6, x1: x + 15, y1: y - 6 - up, wide: 4, step: 40, rail: 2, inks: [FRAME[3], WALL[3]] })
  }
}

/* Where the rest of it was torn away. */
function torn(p: Plate): void {
  const { left, top, w, h } = p.box
  for (let y = top; y < top + h; y++) {
    const n = Math.floor(y / TORN.tooth)
    const f = y / TORN.tooth - n
    const at = TORN.x + (hash(n, 71) * (1 - f) + hash(n + 1, 71) * f - 0.5) * 2 * TORN.ragged
    for (let x = Math.ceil(at); x < left + w; x++) {
      p.cut(x, y)
    }
  }
  for (const [y, k] of [[SLIP.up, 1], [SLIP.down, 2]] as const) {
    cord(p, [[TORN.x - 24, y], [TORN.x + 18, y + 9 * k], [TORN.x + 40, y - 6], [TORN.x + 66, y + 12]], FRAME[2])
    cord(p, [[TORN.x - 20, y + 9], [TORN.x + 12, y + 24], [TORN.x + 30, y + 15 * k]], FRAME[1])
  }
}

/* Nobody is at home: its mouth is dark. */
function dead(p: Plate): void {
  for (let j = -12; j <= 12; j++) {
    const half = 4 * Math.sqrt(1 - (j / 13) ** 2)
    for (let i = -half; i <= half; i++) {
      p.put(-75 + i, -24 + j, DARKS[0])
    }
  }
}

/* The lid of the shaft was thrown open from within; one sees into it. */
function lid(p: Plate): void {
  /* Its wall is torn open there, so that the ladder is seen in it. */
  const torn = (x: number): number => LID.y0 + RUNG.torn - Math.round(hash(Math.floor((x - LID.x0) / 3), 2214) * 9) - Math.round(Math.abs(x - LID.x1 + RUNG.to + 3) * 0.32)
  flatIn(p, { x0: LID.x0, y0: LID.y0, x1: LID.x1, y1: LID.y0 + RUNG.torn + 2 }, (x, y) => (y < torn(x) ? DARKS[0] : y < torn(x) + 2 ? FRAME[2] : null))
  bar(p, LID.x1 + 1, LID.y0 + 1, LID.x1 + 15, LID.y0 - 26, 4, FRAME[2])
  bar(p, LID.x1 + 5, LID.y0 - 1, LID.x1 + 18, LID.y0 - 25, 1, RAIL)
  for (const x of [LID.x0 - 8, LID.x0 - 4]) {
    bar(p, x, LID.y0 + 2, x - 3, LID.y0 - 6 - (x % 5), 2, FRAME[1])
  }
  barIn(p, DOCK.x - 38, DOCK.sole - 2, DOCK.x - 30, DOCK.sole - 2, 2, FRAME[1])
}

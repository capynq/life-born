import { hash, type RGB } from '../../../base/math'
import { BRASS, CLOTH, FRAME, PAPER, RAIL, SEAM } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, cord, drum, flat } from '../../look/shapes'
import { WHITE, type Dyes } from '../../look/yard/inks'
import { FLOOR, LIVING, PORTHOLE, STAIRS } from '../../plans/yardRooms.constants'
import { HANGS } from '../rooms.constants'
import { PLACES } from '../places.constants'
import { cutOf, floorOf, shelf, wall } from './walls'

const WOOD: readonly RGB[] = [[92, 60, 44], [126, 84, 58], [158, 110, 74]]
const DARK: RGB = [22, 20, 30]
const GREEN: readonly RGB[] = [[58, 112, 74], [98, 160, 82], [150, 200, 104]]

/* Where they live: down the stairs, a bed in the wall, a stove, a table under a round window, and the garden. `sign`: what they paint on all that is theirs. */
export function* layLiving(p: Plate, dyes: Dyes, sign: readonly string[]): Generator<void> {
  yield* wall(p, LIVING, { hoop: 43, dado: 18, dyes, salt: 17 })
  stairs(p, dyes)
  coats(p, dyes)
  yield
  bunk(p, dyes)
  yield
  stove(p, dyes)
  table(p)
  yield
  window(p)
  banner(p, dyes, sign)
  shelf(p, 60, 92, -4, 5, dyes)
  shelf(p, 92, 112, 8, 9, dyes)
  yield
  bed(p)
  floorOf(p, 57, LIVING.x1, FLOOR)
  above(p, dyes)
  cutOf(p)
  yield
}

/* Under the stairs is all they have: drawers, each with its handle. */
function stairs(p: Plate, dyes: Dyes): void {
  STAIRS.slice(0, -1).forEach(([x, y], n) => {
    const to = STAIRS[n + 1][0]
    flat(p, { x0: x, y0: y, x1: to, y1: FLOOR }, (i, j) => {
      const row = Math.floor((FLOOR - j - 1) / 9)
      const edge = j < y + 2
      return edge ? WOOD[2] : (FLOOR - j) % 9 === 0 ? SEAM : (FLOOR - j) % 9 === 5 && (i - x) % 9 > 1 && (i - x) % 9 < 4 ? BRASS[3] : (row + n) % 3 === 0 ? dyes.mid : WOOD[1]
    }, 0, -0.1)
  })
  bar(p, 22, -6, 57, 28, 2, RAIL)
  for (const [x, y] of [[23, -5], [39, 11], [56, 27]]) {
    bar(p, x, y, x, y + 17, 1, FRAME[3])
  }
}

/* Two suits on their hooks, by the door. */
function coats(p: Plate, dyes: Dyes): void {
  bar(p, 7, -22, 21, -22, 2, WOOD[1])
  for (const [x, c] of [[10, dyes.fill], [18, WHITE[2]]] as const) {
    ball(p, x, -18, 3, () => WHITE[1])
    flat(p, { x0: x - 3, y0: -15, x1: x + 3, y1: -1 }, (i, j) => (j > -8 && i === x ? null : j === -9 ? RAIL : c))
  }
}

/* A bed in the wall, with a curtain, and one more over it full of things. */
function bunk(p: Plate, dyes: Dyes): void {
  const { x0, x1, y } = PLACES.bunk
  flat(p, { x0: x0 - 3, y0: 6, x1: x1 + 3, y1: FLOOR }, () => WOOD[1])
  flat(p, { x0, y0: 9, x1, y1: 40 }, (_, j) => (j < 12 ? DARK : [58, 44, 52]))
  flat(p, { x0, y0: y, x1, y1: y + 5 }, (i) => (i < x0 + 8 ? WHITE[3] : (i - x0) % 6 < 3 ? CLOTH[2] : CLOTH[3]), 0, -0.5)
  flat(p, { x0, y0: y + 5, x1, y1: FLOOR }, (i) => ((i - x0) % 15 === 14 ? SEAM : WOOD[0]))
  for (let k = 0; k < 7; k++) {
    bar(p, x1 - 1 - k, 9, x1 - 1 - k * 0.4, y + 2, 1, k % 2 === 0 ? dyes.fill : dyes.mid)
  }
  ball(p, x0 + 4, 16, 2, () => [255, 226, 160])
}

/* The stove, a pot on it, and its pipe. */
function stove(p: Plate, dyes: Dyes): void {
  const { x } = PLACES.stove
  flat(p, { x0: x - 9, y0: 26, x1: x + 9, y1: FLOOR }, (i, j) => (j < 29 ? WHITE[2] : Math.abs(i - x) < 6 && j > 31 && j < 40 ? (Math.abs(i - x) < 5 && j > 32 && j < 39 ? [255, 150, 70] : FRAME[0]) : WHITE[0]), 0, -0.2)
  drum(p, x - 5, x + 3, 22, 4, 4, (_, j) => (j < 19 ? BRASS[3] : BRASS[2]))
  bar(p, x + 3, 21, x + 7, 19, 1, BRASS[1])
  bar(p, x + 6, -2, x + 6, 18, 3, FRAME[2])
  flat(p, { x0: x + 1, y0: 16, x1: x + 11, y1: 19 }, () => dyes.mid)
}

function table(p: Plate): void {
  const { table: { x0, x1, y }, seats } = PLACES
  flat(p, { x0, y0: y, x1, y1: y + 3 }, () => WOOD[2], 0, -0.7)
  for (const x of [x0 + 3, x1 - 4]) {
    bar(p, x, y + 3, x, FLOOR - 2, 2, WOOD[0])
  }
  for (const { x } of seats) {
    flat(p, { x0: x - 4, y0: 36, x1: x + 4, y1: 38 }, () => CLOTH[2], 0, -0.7)
    bar(p, x, 38, x, FLOOR - 2, 2, FRAME[2])
  }
}

/* The small round window: nothing but what is behind it. */
function window(p: Plate): void {
  const { x, y, r } = PORTHOLE
  ball(p, x, y, r + 4, (i, j) => (Math.floor(((Math.atan2(j - y, i - x) + 7) * 12) / 6.283) % 2 === 0 ? FRAME[3] : FRAME[2]))
  hole(p, x, y, r)
}

export function hole(p: Plate, x: number, y: number, r: number): void {
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r) {
        p.cut(x + i, y + j)
      }
    }
  }
}

function banner(p: Plate, dyes: Dyes, sign: readonly string[]): void {
  const [x, y] = [101, -34]
  flat(p, { x0: x - 8, y0: y, x1: x + 8, y1: y + 26 }, (i, j) => {
    if (j > y + 21 && Math.abs(i - x + 0.5) < (j - y - 21) * 1.4) {
      return null
    }
    const c = sign[j - y - 5]?.[i - x + 5] ?? '.'
    return j < y + 2 ? RAIL : c !== '.' ? WHITE[3] : dyes.fill
  })
}

/* What the garden grows in; what grows is painted live. */
function bed(p: Plate): void {
  const { x0, x1, y } = PLACES.bed
  flat(p, { x0, y0: y, x1, y1: FLOOR }, (i, j) => (j < y + 2 ? [70, 46, 38] : (i - x0) % 8 === 0 ? WOOD[0] : WOOD[1]), 0, -0.2)
  for (const x of [x0 + 1, x1 - 2]) {
    bar(p, x, 0, x, y, 1, FRAME[3])
  }
  flat(p, { x0, y0: -2, x1, y1: 1 }, () => FRAME[1])
}

/* What hangs from the ceiling: lamps under shades, and green that has grown down. */
function above(p: Plate, dyes: Dyes): void {
  for (const { x, y } of HANGS) {
    bar(p, x, LIVING.y0, x, y - 4, 1, FRAME[1])
    for (let j = 0; j < 6; j++) {
      flat(p, { x0: x - 2 - j, y0: y - 5 + j, x1: x + 2 + j, y1: y - 4 + j }, () => (j === 5 ? dyes.pale : dyes.fill))
    }
  }
  for (const [x, long] of [[62, 16], [118, 11], [172, 20]] as const) {
    flat(p, { x0: x - 4, y0: LIVING.y0 + 2, x1: x + 4, y1: LIVING.y0 + 6 }, () => CLOTH[1])
    for (let k = -2; k <= 2; k++) {
      const deep = long * (0.5 + hash(k + x, 3) * 0.6)
      cord(p, [[x + k, LIVING.y0 + 4], [x + k * 2.4, LIVING.y0 + 4 + deep * 0.6], [x + k * 2, LIVING.y0 + 5 + deep]], GREEN[(k + 5) % 3])
    }
  }
  flat(p, { x0: 113, y0: 14, x1: 118, y1: 21 }, () => PAPER)
}

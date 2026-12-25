import { clamp, hash, hex, type RGB } from '../../base/math'
import { BRASS, CLOTH, CUT, FRAME, PANE, PAPER, PLATE, RAIL, SEAM, STAINED, WALL } from './look.constants'
import type { Screen } from '../../base/screen'
import type { Plate } from './plate'
import { ball, bar, cord, drum, flat, lumps, shadeOf } from './shapes'

/* A room as one sees it from the side: how far it goes, and where its round window is. */
export interface Room { x0: number; x1: number; r: number }

export const ROOMS: readonly Room[] = [{ x0: -56, x1: -4, r: 30 }, { x0: 4, x1: 116, r: 54 }, { x0: 122, x1: 236, r: 54 }]
/* What one goes through from room to room, from its upper edge to its lower. */
export const DOORS = [{ x0: -78, x1: -56, y0: -37, y1: -11 }, { x0: -4, x1: 4, y0: -13, y1: 15 }, { x0: 116, x1: 122, y0: -16, y1: 14 }] as const
export const EYE = { x: 184, y: -8, r: 29 } as const

/* So many columns of a wall are laid in one step. */
const SLICE = 30

const GREEN = hex('#6f8a5a')
const DEAD = hex('#7a6a4a')

export const inDoor = (x: number, y: number): boolean => DOORS.some((d) => x >= d.x0 && x < d.x1 && y >= d.y0 && y < d.y1)
export const inRoom = (x: number, y: number): boolean => inDoor(x, y) || ROOMS.some((r) => x >= r.x0 && x < r.x1 && Math.abs(y) < r.r)

/* The far wall, hollow toward us: hoops, panels between them, and pipes along it. */
function back(p: Plate, { x0, x1, r }: Room, salt: number): void {
  for (let x = x0; x < x1; x++) {
    for (let y = -r; y < r; y++) {
      const v = (y + 0.5) / r
      const round = Math.asin(clamp(v, -1, 1)) * 2.4
      const hoop = Math.floor((x + 600) / 27)
      const rib = (x + 600) % 27 < 3
      const n = Math.floor(round + 9) * 31 + hoop
      const seam = (x + 600) % 27 === 3 || Math.abs((round + 9) % 1) < 0.05
      const c = lumps(x, y, 16, salt) > 0.78 ? shadeOf(STAINED, n, salt, 0) : shadeOf(WALL, n, salt)
      p.put(x, y, rib ? FRAME[2] : seam ? SEAM : c, rib ? ((x + 600) % 27 === 0 ? -0.6 : (x + 600) % 27 === 2 ? 0.6 : 0) : 0, -v * 0.8, 0.75)
    }
  }
}

function pipe(p: Plate, x0: number, x1: number, y: number, wide: number, c: RGB): void {
  drum(p, x0, x1, y, wide / 2, wide / 2, (x) => ((x + 600) % 24 < 2 ? FRAME[1] : c))
}

/* The big round window: nothing but what is behind it. */
function eye(p: Plate): void {
  const { x, y, r } = EYE
  ball(p, x, y, r + 5, (i, j) => (Math.floor(((Math.atan2(j - y, i - x) + 7) * 16) / 6.283) % 2 === 0 ? FRAME[3] : FRAME[2]))
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r) {
        p.cut(x + i, y + j)
      }
    }
  }
  bar(p, x - r, y, x + r, y, 2, FRAME[2])
  bar(p, x, y - r, x, y + r, 2, FRAME[2])
}

/* The one who lived here slept on the wall, in a bag with straps. */
function bed(p: Plate): void {
  const [x, y] = [20, -8]
  flat(p, { x0: x - 9, y0: y - 24, x1: x + 9, y1: y + 24 }, (i, j) => {
    const v = (j - y) / 24
    const w = 8.5 - 3 * Math.max(0, v) ** 2 - (v < -0.8 ? 3 : 0)
    return Math.abs(i - x) > w ? null : Math.abs(i - x) < 1 && v > -0.6 ? CLOTH[0] : CLOTH[1 + (Math.floor((j + i * 0.4) / 5) % 2)]
  })
  flat(p, { x0: x - 6, y0: y - 21, x1: x + 6, y1: y - 13 }, () => PAPER)
  for (const j of [y - 6, y + 10]) {
    bar(p, x - 12, j, x + 12, j, 2, FRAME[0])
  }
  cord(p, [[x + 12, y - 6], [x + 19, y - 11], [x + 23, y - 5], [x + 28, y - 9]], FRAME[1])
}

/* Nights, scratched in by fives: four strokes and one across them. The last five was not finished. */
function nights(p: Plate): void {
  const [x, y] = [38, -34]
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < 3; k++) {
      const [X, Y, left] = [x + k * 12, y + j * 10, j === 2 && k === 2 ? 3 : 5]
      flat(p, { x0: X - 1, y0: Y - 1, x1: X + 9, y1: Y + 7 }, () => SEAM)
      for (let q = 0; q < Math.min(left, 4); q++) {
        bar(p, X + q * 2, Y, X + q * 2, Y + 5, 1, PAPER)
      }
      if (left === 5) {
        bar(p, X - 1, Y + 5, X + 8, Y, 1, PAPER)
      }
    }
  }
}

/* Pictures pinned up: a green world, a small ship, a white figure. */
function pictures(p: Plate): void {
  const leaf = (x: number, y: number, w: number, h: number): void => flat(p, { x0: x, y0: y, x1: x + w, y1: y + h }, () => PAPER)
  leaf(82, -40, 15, 12)
  ball(p, 89, -34, 4, (i, j) => (lumps(i, j, 3, 4) > 0.5 ? GREEN : PANE[3]))
  leaf(100, -36, 11, 14)
  bar(p, 105, -32, 105, -27, 3, STAINED[2])
  p.put(105, -34, PLATE[2])
  leaf(86, -25, 11, 9)
  p.put(91, -22, CLOTH[2])
  p.put(91, -21, FRAME[1])
}

/* What grew here, under glass. */
function garden(p: Plate): void {
  flat(p, { x0: 44, y0: 28, x1: 100, y1: 35 }, (x) => (x % 14 < 1 ? FRAME[0] : BRASS[1]), 0, -0.5)
  for (let k = 0; k < 9; k++) {
    const x = 48 + k * 6
    const high = 6 + hash(k, 3) * 12
    cord(p, [[x, 28], [x + 2 - hash(k, 5) * 4, 28 - high * 0.6], [x + (hash(k, 7) - 0.5) * 10, 28 - high]], k === 3 ? GREEN : DEAD)
  }
  for (const x of [44, 99]) {
    bar(p, x, 4, x, 28, 1, FRAME[3])
  }
  bar(p, 44, 4, 78, 4, 1, FRAME[3])
}

function table(p: Plate): void {
  bar(p, 66, 53, 66, 46, 3, FRAME[1])
  flat(p, { x0: 50, y0: 43, x1: 86, y1: 47 }, () => BRASS[2], 0, -0.6)
}

/* A glass to look at far lights with, on an arm before the window. */
function glass(p: Plate): void {
  bar(p, 150, 53, 150, 30, 4, FRAME[1])
  bar(p, 143, 34, 160, 18, 7, BRASS[2])
  bar(p, 160, 18, 170, 8.5, 9, BRASS[3])
  bar(p, 140, 37, 143, 34, 4, FRAME[0])
  ball(p, 150, 29, 4, () => FRAME[3])
}

/* The seat before the window, its belt come loose. */
function seat(p: Plate): void {
  flat(p, { x0: 126, y0: 22, x1: 132, y1: 46 }, () => CLOTH[2], 0.4)
  flat(p, { x0: 126, y0: 42, x1: 145, y1: 48 }, () => CLOTH[1], 0, -0.6)
  bar(p, 134, 48, 134, 53, 3, FRAME[1])
  cord(p, [[143, 43], [149, 40], [146, 31], [152, 24], [148, 20]], FRAME[3])
}

/* What the chart stands in: a claw on a foot, under the window. */
function holder(p: Plate): void {
  bar(p, 200, 53, 200, 42, 5, FRAME[1])
  flat(p, { x0: 187, y0: 39, x1: 214, y1: 43 }, (x) => (x % 5 === 0 ? RAIL : FRAME[2]), 0, -0.7)
  bar(p, 189, 39, 187, 30, 2, FRAME[3])
  bar(p, 212, 39, 214, 30, 2, FRAME[3])
}

/* All the walls of this room are full of stars: dots pricked in, some with a ring about them. */
function pricked(p: Plate): void {
  for (let k = 0; k < 90; k++) {
    const x = 126 + hash(k, 21) * 106
    const y = -48 + hash(k, 22) * 78
    if (Math.hypot(x - EYE.x, y - EYE.y) < EYE.r + 9) {
      continue
    }
    p.put(x, y, PAPER)
    if (hash(k, 23) > 0.72) {
      p.put(x + 1, y, PAPER)
    }
    if (hash(k, 24) > 0.88) {
      for (let q = 0; q < 16; q++) {
        p.put(x + 4 * Math.cos(q * 0.39), y + 4 * Math.sin(q * 0.39), STAINED[3])
      }
    }
  }
}

/* The suit that hung here for its owner, and the tools beside it. */
function hangers(p: Plate): void {
  bar(p, -50, -20, -24, -20, 1, RAIL)
  flat(p, { x0: -49, y0: -18, x1: -37, y1: 10 }, (x, y) => {
    const j = y + 18
    const w = j < 3 ? 2 : j < 14 ? 5.5 : 4
    return Math.abs(x + 43) > w || (j > 15 && x === -43) ? null : j > 24 ? FRAME[0] : j === 3 ? STAINED[2] : PAPER
  })
  bar(p, -30, -19, -30, -4, 2, BRASS[2])
  bar(p, -33, -5, -27, -5, 3, FRAME[3])
  bar(p, -22, -19, -22, -8, 1, FRAME[3])
  ball(p, -22, -6, 3, () => CLOTH[2])
}

/* The rim of the opened wall, cut through. */
function rim(p: Plate): void {
  const ring = ({ x0, x1, r }: Room): void => {
    for (let x = x0 - CUT.wide; x < x1 + CUT.wide; x++) {
      for (let y = -r - CUT.wide; y < r + CUT.wide; y++) {
        if (!inRoom(x, y)) {
          const deep = Math.min(...[x0 - x, x - x1 + 1, -r - y, y - r + 1].map((d) => (d > 0 ? d : 99)))
          p.put(x, y, deep === 1 || deep === CUT.wide ? CUT.ink : CUT.core, 0, 0, 1)
        }
      }
    }
  }
  ROOMS.forEach(ring)
}

/* What one sees when the near wall is open. */
export function* layRooms(p: Plate): Generator<void> {
  drum(p, 240, 268, 0, 58, 24, (x, y) => (x < 242 ? CUT.ink : shadeOf(PLATE, Math.floor(y / 14) + Math.floor(x / 14) * 9, 12)))
  for (const [k, r] of ROOMS.entries()) {
    for (let x0 = r.x0; x0 < r.x1; x0 += SLICE) {
      back(p, { ...r, x0, x1: Math.min(r.x1, x0 + SLICE) }, 50 + k)
      yield
    }
  }
  drum(p, -76, -56, -24, 14, 14, (x) => (x % 5 === 0 ? SEAM : FRAME[1]))
  for (const { x0, x1, y0, y1 } of DOORS.slice(1)) {
    flat(p, { x0, y0, x1, y1 }, (x, y) => (y < y0 + 2 || y > y1 - 3 ? FRAME[3] : x === x0 || x === x1 - 1 ? FRAME[2] : WALL[0]))
  }
  pipe(p, 4, 116, -47, 5, FRAME[2])
  pipe(p, 4, 116, -41, 3, BRASS[1])
  pipe(p, 122, 236, 47, 5, FRAME[2])
  for (const part of [hangers, bed, nights, pictures, garden, table, pricked, eye, glass, seat, holder, rim]) {
    part(p)
    yield
  }
}

/* The edge of the cut shines a little of itself, so that one sees where the wall is open. */
export function paintCut(s: Screen, X: number, Y: number, a: number): void {
  for (const { x0, x1, r } of ROOMS) {
    for (let x = x0; x < x1; x++) {
      s.ink(X + x, Y - r - 1, CUT.ink, a)
      s.ink(X + x, Y + r, CUT.ink, a)
    }
    for (let y = -r; y < r; y++) {
      for (const x of [x0 - 1, x1]) {
        if (!inRoom(x, y)) {
          s.ink(X + x, Y + y, CUT.ink, a)
        }
      }
    }
  }
}

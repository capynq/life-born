import { hash, hex, type RGB } from '../../base/math'
import { BRASS, CLOTH, FRAME, PANE, PAPER, PLATE, STAINED } from './look.constants'
import type { Plate } from './plate'
import { ball, bar, cord, flat } from './shapes'

const LEAF = hex('#7f9a62')
const SOIL = hex('#5a4030')
const ICE = hex('#a9c4e0')
const CAN = [hex('#6a2a2c'), hex('#b8452f'), hex('#ffc86a')] as const
const CELL = [hex('#5a6f7a'), hex('#8df0c8')] as const
const CHART = { glass: hex('#1c3a4c'), edge: hex('#8fd8e0'), light: hex('#dffcff'), warm: hex('#ffd9a0') } as const

type Thing = (p: Plate, x: number, y: number) => void

const mug: Thing = (p, x, y) => {
  flat(p, { x0: x - 3, y0: y - 3, x1: x + 3, y1: y + 4 }, (_, j) => (j === y - 1 ? CLOTH[3] : PAPER))
  bar(p, x + 4, y - 1, x + 4, y + 1, 1, PAPER)
}

/* It went on growing toward the window for a while. */
const pot: Thing = (p, x, y) => {
  cord(p, [[x, y - 3], [x + 2, y - 8], [x + 7, y - 13], [x + 13, y - 14]], LEAF)
  cord(p, [[x + 1, y - 5], [x - 3, y - 10], [x - 4, y - 15]], LEAF)
  for (const [i, j] of [[8, -15], [13, -16], [5, -10], [-5, -16], [-5, -11]]) {
    flat(p, { x0: x + i, y0: y + j, x1: x + i + 3, y1: y + j + 2 }, () => LEAF)
  }
  flat(p, { x0: x - 4, y0: y - 3, x1: x + 5, y1: y + 5 }, (i, j) => (j < y - 1 ? STAINED[3] : Math.abs(i - x) > 3 && j > y + 2 ? null : STAINED[2]))
  for (let k = 0; k < 9; k++) {
    p.put(x - 6 + hash(k, 3) * 20, y - 3 + hash(k, 4) * 14, SOIL)
  }
}

/* Water that froze as it hung there. */
const water: Thing = (p, x, y) => {
  ball(p, x, y, 3.4, () => ICE)
  ball(p, x + 8, y - 5, 2, () => ICE)
  p.put(x + 4, y + 7, ICE)
  p.put(x - 6, y - 4, ICE)
}

const jar: Thing = (p, x, y) => {
  flat(p, { x0: x - 3, y0: y - 4, x1: x + 3, y1: y + 4 }, (_, j) => (j < y - 2 ? BRASS[3] : j > y ? CLOTH[1] : PANE[3]))
}

const tube: Thing = (p, x, y) => {
  bar(p, x - 7, y + 2, x + 7, y - 3, 4, PLATE[2])
  bar(p, x + 6, y - 3, x + 8, y - 4, 4, FRAME[1])
}

const page: Thing = (p, x, y) => {
  flat(p, { x0: x - 5, y0: y - 4, x1: x + 5, y1: y + 4 }, (i, j) => (i - x + (j - y) * 0.4 > 4 || i - x + (j - y) * 0.4 < -5 ? null : hash(i * 13 + j * 71, 5) > 0.93 ? FRAME[1] : PAPER))
}

/* What somebody had in his hand last: a spanner with two jaws, and a driver with a red grip. */
const spanner: Thing = (p, x, y) => {
  bar(p, x - 5, y + 3, x + 4, y - 2, 2, FRAME[3])
  for (const [i, j, k] of [[-6, 4, -1], [5, -3, 1]] as const) {
    ball(p, x + i, y + j, 3, () => PLATE[2])
    p.cut(x + i + k * 2, y + j)
    p.cut(x + i + k * 2, y + j - k)
    p.cut(x + i + k, y + j)
  }
}

const driver: Thing = (p, x, y) => {
  bar(p, x - 6, y + 1, x - 1, y, 4, CAN[1])
  bar(p, x, y, x + 7, y - 1, 1, PLATE[3])
}

export const THINGS = { mug, pot, water, jar, tube, page, spanner, driver } as const

/* The chart: a pane of dark glass, and in it lights that are not all still there. Drawn as it shines, on the plate it is only glass. */
export const CHART_LIGHTS: readonly { x: number; y: number; c: RGB }[] = Array.from({ length: 17 }, (_, k) => ({
  x: Math.round(-9 + hash(k, 61) * 18),
  y: Math.round(-7 + hash(k, 62) * 14),
  c: hash(k, 63) > 0.7 ? CHART.warm : CHART.light,
}))

export function layChart(p: Plate, x: number, y: number): void {
  flat(p, { x0: x - 12, y0: y - 9, x1: x + 13, y1: y + 10 }, (i, j) => (Math.abs(i - x) === 12 || Math.abs(j - y) === 9 ? CHART.edge : CHART.glass))
}
export const CHART_GLOW = CHART.edge

/* A canister of fuel: a red can with a ring about it, and one warm slit that tells it is full. */
export const layCan = (p: Plate, x: number, y: number): void => {
  bar(p, x - 7, y, x + 7, y, 9, CAN[1])
  for (const i of [-5, 5]) {
    bar(p, x + i, y - 4, x + i, y + 4, 1, FRAME[3])
  }
  bar(p, x + 8, y - 1, x + 10, y - 1, 3, FRAME[2])
  bar(p, x - 3, y + 1, x + 3, y + 1, 1, CAN[2])
}

/* The tip of a rod that called home: a brass foot, a collar, and a bead of glass. */
export const layTip = (p: Plate, x: number, y: number): void => {
  bar(p, x - 8, y, x + 2, y, 3, BRASS[2])
  bar(p, x - 4, y - 3, x - 4, y + 3, 2, FRAME[3])
  bar(p, x + 1, y - 2, x + 1, y + 2, 2, BRASS[3])
  ball(p, x + 6, y, 3.4, () => CAN[2])
}

/* A plate of iron like those she carries: riveted, one corner burnt. */
export const layPlate = (p: Plate, x: number, y: number): void => {
  flat(p, { x0: x - 8, y0: y - 6, x1: x + 8, y1: y + 6 }, (i, j) => {
    const [u, v] = [i - x, j - y]
    if (u + v > 10 || u - v < -11) {
      return null
    }
    return (Math.abs(u) === 6 || u === 5) && Math.abs(v) === 4 ? FRAME[0] : u - v < -7 ? STAINED[1] : u === 0 ? FRAME[1] : PLATE[1]
  })
}

/* A cell: small enough for a hand, with a window in which it is still green. */
export const layCell = (p: Plate, x: number, y: number): void => {
  flat(p, { x0: x - 3, y0: y - 5, x1: x + 3, y1: y + 5 }, (i, j) => (j < y - 3 || j > y + 2 ? BRASS[3] : Math.abs(i - x + 0.5) < 2 ? CELL[1] : CELL[0]))
}

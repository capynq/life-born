import { hash } from '../../base/math'
import { BRASS, CLOTH, FRAME, PANE, PLATE, RAIL, SEAM, STAINED } from './look.constants'
import type { Plate } from './plate'
import { bar, drum as round, flat } from './shapes'

type Thing = (p: Plate, x: number, y: number) => void

/* A box with a frame of steel about it, a strap across, and a mark. */
const crate: Thing = (p, x, y) => {
  flat(p, { x0: x - 7, y0: y - 7, x1: x + 8, y1: y + 8 }, (i, j) => {
    const [u, v] = [Math.abs(i - x), Math.abs(j - y)]
    return u === 7 || v === 7 ? BRASS[1] : u === 6 || v === 6 ? BRASS[3] : u === v ? BRASS[1] : j === y || j === y + 1 ? CLOTH[2] : hash(i * 7 + Math.floor(j / 4), 3) > 0.8 ? BRASS[1] : BRASS[2]
  }, 0.5, -0.5)
  flat(p, { x0: x - 2, y0: y - 2, x1: x + 3, y1: y + 4 }, () => RAIL, 0.5, -0.6)
}

/* A wing of cells for the light, torn off along one side. */
const panel: Thing = (p, x, y) => {
  flat(p, { x0: x - 13, y0: y - 6, x1: x + 12, y1: y + 7 }, (i, j) => {
    const torn = i - x > 6 + hash(j, 9) * 6
    const line = (i - x + 13) % 6 === 0 || (j - y + 6) % 6 === 0
    return torn ? null : line ? FRAME[3] : (i + j) % 9 === 0 ? PANE[3] : PANE[2]
  }, 0.4, -0.7)
  bar(p, x - 17, y, x - 12, y, 2, FRAME[2])
}

/* A beam of a frame, with its bracing. */
const girder: Thing = (p, x, y) => {
  bar(p, x - 19, y - 4, x + 17, y - 4, 2, PLATE[2])
  bar(p, x - 17, y + 4, x + 19, y + 4, 2, PLATE[1])
  for (let k = -16; k < 16; k += 8) {
    bar(p, x + k, y - 3, x + k + 7, y + 3, 1, PLATE[2])
    bar(p, x + k, y - 3, x + k, y + 3, 1, k === 0 ? STAINED[2] : PLATE[1])
  }
}

/* A drum with two rings about it. */
const drum: Thing = (p, x, y) => {
  round(p, x - 8, x + 9, y, 6, 6, (i, j) => (i === x - 8 || i === x + 8 ? FRAME[3] : i === x - 4 || i === x + 4 ? SEAM : j < y - 3 ? CLOTH[3] : Math.abs(i - x) < 3 ? RAIL : CLOTH[2]))
}

/* A small drum of rope with a handle, and the lamp in its middle. */
const reel: Thing = (p, x, y) => {
  flat(p, { x0: x - 5, y0: y - 5, x1: x + 6, y1: y + 6 }, (i, j) => {
    const d = Math.hypot(i - x, j - y)
    return d > 5.4 ? null : d > 4.2 ? FRAME[3] : d > 1.6 ? (Math.round(d + i * 0.3) % 2 === 0 ? BRASS[1] : CLOTH[3]) : RAIL
  }, 0.5, -0.6)
  bar(p, x + 5, y - 4, x + 8, y - 6, 2, FRAME[2])
}

export const SCRAPS = { crate, panel, girder, drum, reel } as const

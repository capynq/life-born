import { clamp, hash, hex } from '../../../base/math'
import { BRASS, FRAME, PLATE, RAIL, SEAM, STAINED } from '../../look/look.constants'
import type { Plate } from '../../look/plate'
import { ball, bar, cord, flat, lumps } from '../../look/shapes'
import { layCell } from '../../look/things'
import type { Box, Spot } from '../../plans/plan'
import { FROST } from '../faults.constants'
import type { Broken, Fault } from '../faultPlan'
import { layClip, laySafe } from './safe'

const DEEP = hex('#0b0d18')
const SKY = hex('#0b1024')
const STARRY = hex('#b9cdf4')
const SOOT = hex('#15131c')
const RUBBER = hex('#39313c')
const COPPER = hex('#c9783e')
const SEALED = hex('#e8dcc4')

/* The box a cell goes into: a frame with a window for it, and a hollow of its shape while that is empty. */
export function laySocket(p: Plate, { x, y }: Spot, full: boolean): void {
  flat(p, { x0: x - 8, y0: y - 9, x1: x + 8, y1: y + 9 }, (i, j) => (Math.abs(i - x + 0.5) > 6 && Math.abs(j - y + 0.5) > 7 ? BRASS[3] : FRAME[2]))
  flat(p, { x0: x - 5, y0: y - 6, x1: x + 5, y1: y + 6 }, () => DEEP)
  if (full) {
    layCell(p, x, y)
  } else {
    bar(p, x - 2, y - 5, x + 2, y - 5, 1, BRASS[2])
    bar(p, x - 2, y + 5, x + 2, y + 5, 1, BRASS[2])
  }
}

/* The pipe that leads from a box to what it feeds. */
export function layLead(p: Plate, ways: readonly Spot[]): void {
  for (let k = 0; k + 1 < ways.length; k++) {
    bar(p, ways[k].x, ways[k].y, ways[k + 1].x, ways[k + 1].y, 3, BRASS[1])
    ball(p, ways[k + 1].x, ways[k + 1].y, 2.4, () => BRASS[2])
  }
}

/* A lamp under its cap. */
export function layLamp(p: Plate, { x, y }: Spot): void {
  flat(p, { x0: x - 5, y0: y - 5, x1: x + 6, y1: y - 1 }, () => FRAME[2])
  ball(p, x, y, 2.6, () => hex('#d9cfae'))
}

/* What makes the weight: a wheel in its housing on the floor, with the box for a cell in its hub. */
export function layDrive(p: Plate, { x, y }: Spot, floor: number, full: boolean): void {
  ball(p, x, y - 4, 14, (i, j) => {
    const d = Math.hypot(i - x, j - y + 4)
    const spoke = Math.abs(Math.sin(Math.atan2(j - y + 4, i - x) * 3)) < 0.28
    return d > 12 ? PLATE[1] : d > 10.6 ? SEAM : spoke ? FRAME[2] : FRAME[0]
  })
  flat(p, { x0: x - 15, y0: floor - 5, x1: x + 15, y1: floor }, (i) => ((i - x + 40) % 8 < 2 ? RAIL : PLATE[1]))
  laySocket(p, { x, y }, full)
}

/* A cable that hangs torn beside a door, and what is left of it below; `whole`: the ends are one again. */
export function layCable(p: Plate, { x, y }: Spot, { y0, y1 }: Box, whole: boolean): void {
  if (!whole) {
    for (let j = y - 16; j < y + 18; j++) {
      for (let i = x - 13; i < x + 14; i++) {
        const near = 1 - Math.hypot(i - x, (j - y) * 0.8) / 14
        p.tint(i, j, SOOT, clamp(near * 1.5) * (0.35 + 0.5 * lumps(i, j, 4, 71)))
      }
    }
  }
  flat(p, { x0: x - 6, y0: y0 - 2, x1: x + 6, y1: y0 + 6 }, (_, j) => (j === y0 + 2 ? SEAM : FRAME[2]))
  flat(p, { x0: x - 5, y0: y1 + 2, x1: x + 5, y1: y1 + 9 }, (_, j) => (j === y1 + 5 ? SEAM : FRAME[2]))
  for (const e of [0, 1]) {
    cord(p, [[x + e, y0 + 5], [x + 4 + e, y0 + 14], [x - 3 + e, y - 9], [x + e, y - (whole ? 1 : 3)]], RUBBER)
    cord(p, [[x + e, y1 + 3], [x + 2 + e, y1 - 2], [x + 1 + e, y + 8], [x + e, y + (whole ? 1 : 6)]], RUBBER)
  }
  if (whole) {
    bar(p, x, y - 3, x, y + 3, 3, SEALED)
    return
  }
  for (const [i, j] of [[-2, 1], [0, 2], [2, 0], [3, 1]]) {
    bar(p, x, y - 3, x + i, y + j, 1, COPPER)
  }
}

/* A crack in the wall, from its middle both ways: how far it runs and how wide it gapes there. */
const CRACK = [[-11, -9, 0], [-7, -5, 1], [-4, -6, 1], [0, 0, 2], [3, 2, 2], [6, 7, 1], [10, 8, 1], [13, 12, 0]] as const
/* Where a finer one runs off, and how far. */
const SPLITS = [[0.12, -9, 2], [0.3, 2, -13], [0.42, -8, 9], [0.62, 11, -7], [0.74, -3, 12], [0.92, 4, -4]] as const
export const crackAt = (f: number): Spot => {
  const k = Math.min(CRACK.length - 2, Math.floor(clamp(f) * (CRACK.length - 1)))
  const g = clamp(f) * (CRACK.length - 1) - k
  return { x: CRACK[k][0] + (CRACK[k + 1][0] - CRACK[k][0]) * g, y: CRACK[k][1] + (CRACK[k + 1][1] - CRACK[k][1]) * g }
}

export function layCrack(p: Plate, { x, y }: Spot, whole: boolean): void {
  for (let k = 0; k < 80; k++) {
    const { x: i, y: j } = crackAt(k / 79)
    const wide = CRACK[Math.round((k / 79) * (CRACK.length - 1))][2]
    if (whole) {
      bar(p, x + i, y + j - 0.6, x + i, y + j + 0.6, 2, k % 5 < 3 ? SEALED : BRASS[2])
      continue
    }
    for (let e = -wide - 1; e <= wide + 1; e++) {
      const rim = Math.abs(e) > wide
      p.put(x + i, y + j + e, rim ? PLATE[3] : hash(k * 7 + e, 77) > 0.94 ? STARRY : SKY, 0, rim ? Math.sign(e) * -0.8 : 0, 1)
    }
  }
  /* Finer ones run off from it into the wall. */
  for (const [f, i, j] of whole ? [] : SPLITS) {
    const { x: a, y: b } = crackAt(f)
    bar(p, x + a, y + b, x + a + i * 0.6, y + b + j * 0.5, 1, SKY)
    bar(p, x + a + i * 0.6, y + b + j * 0.5, x + a + i, y + b + j, 1, SKY)
  }
}

/* Frost on whatever is about a crack, thinner the farther from it; `much` of it is left. */
export function layFrost(p: Plate, at: Spot, much: number): void {
  const { box: { left, top, w, h } } = p
  for (let y = top; y < top + h; y++) {
    for (let x = left; x < left + w; x++) {
      const d = Math.hypot(x - at.x, y - at.y) / FROST.r
      const fern = lumps(x + y * 0.5, y - x * 0.3, 7, 73) * 0.7 + hash(x + y * 811, 74) * 0.45
      const a = clamp((1.15 - d - fern * 0.75) * 2.2) * much
      if (a > 0.06) {
        p.tint(x, y, FROST.c, a * FROST.thick)
      }
    }
  }
}

/* The slab of a door that is stuck, `f` of its way up into the wall; what is under it stays as it is. */
export function laySlab(p: Plate, { x0, y0, x1, y1 }: Box, f: number): void {
  const up = Math.round(f * (y1 - y0))
  flat(p, { x0, y0, x1, y1: y1 - up }, (x, y) => {
    const v = y + up - y0
    const h = y1 - y0
    const stripe = v > h - 9 && v < h - 3
    return stripe ? ((x + v) % 6 < 3 ? RAIL : SEAM) : v % 9 === 0 ? SEAM : hash((x >> 1) * 31 + (v >> 1), 78) > 0.86 ? STAINED[1] : PLATE[1]
  })
}

/* How it all is just now. */
export interface AsItIs {
  broken: Broken
  mended(k: Fault): boolean
  /* How far the slab of a stuck door is up, how far the leaves of the safe are open, and how much frost is left about a crack: each 0 to 1. */
  slab: number
  lid: number
  frost(k: Fault): number
}

/* The pipe from a box goes up the wall and along to the first lamp. */
function layFed(p: Plate, { at, room }: Fault, { dead }: Broken): void {
  const [lamp] = dead.find((k) => k.room === room)?.lamps ?? []
  if (lamp !== undefined) {
    layLead(p, [{ x: at.x, y: at.y - 9 }, { x: at.x, y: lamp.y - 6 }, { x: lamp.x, y: lamp.y - 6 }])
  }
}

/* All that is wrong with it and all that is mended, on whatever piece of its wall. */
export function layAll(p: Plate, { broken, mended, slab, lid, frost }: AsItIs): void {
  const { faults, dead, lock } = broken
  for (const k of faults) {
    if (k.is === 'air') {
      layFrost(p, k.at, frost(k))
    }
  }
  for (const k of faults.filter((q) => q.is === 'lamp')) {
    layFed(p, k, broken)
  }
  dead.forEach(({ lamps }) => lamps.forEach((l) => layLamp(p, l)))
  for (const k of faults) {
    const { is, at, box } = k
    if (is === 'cable') {
      layCable(p, at, box, mended(k))
    } else if (is === 'air') {
      layCrack(p, at, mended(k))
    } else if (is === 'weight') {
      layDrive(p, at, box.y1, mended(k))
    } else {
      if (is === 'door') {
        layLead(p, [{ x: at.x + 8, y: at.y }, { x: box.x0 + 1, y: at.y }])
        laySlab(p, box, slab)
      }
      laySocket(p, at, mended(k))
    }
  }
  broken.cells.forEach((c) => layClip(p, c))
  laySafe(p, lock.at, lid)
}

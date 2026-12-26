import { clamp } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import { PUFF } from '../../land/view/puff'
import type { Lake } from '../keep/course'
import { HOLLOW, SHORE } from '../river.constants'
import type { Relief } from './relief'

/* How much higher the ground counts here than it is, so that a shore wanders where the ground is even. */
const uneven = (o: number, w: number): number => PUFF[(((o / w) * HOLLOW.shore) & 255) * 256 + (((o % w) * HOLLOW.shore) & 255)] * HOLLOW.uneven

/* A sheet as large as a ground on which cells are marked, wiped by taking the next mark: what is asked many times in a second makes nothing new. */
class Marks {
  private on = new Uint32Array(0)
  private at = new Int32Array(0)
  private now = 0

  /* A clean sheet for `n` cells. */
  wipe(n: number): void {
    if (this.on.length < n || this.now > 0xfffffff0) {
      this.on = new Uint32Array(n)
      this.at = new Int32Array(n)
      this.now = 0
    }
    this.now++
  }

  has(o: number): boolean {
    return this.on[o] === this.now
  }

  put(o: number, k: number): void {
    this.on[o] = this.now
    this.at[o] = k
  }

  /* What was put there, or -1. */
  get(o: number): number {
    return this.on[o] === this.now ? this.at[o] : -1
  }
}

const marks = new Marks()

/* A hollow of the ground from one cell of it up to a level: all that lies lower and hangs together. */
export function hollowAt(g: Relief, from: number, level: number, most: number = HOLLOW.most): Int32Array {
  const { floor, wet, w } = g
  const all = new Int32Array(most + 4)
  marks.wipe(floor.length)
  marks.put(from, 0)
  all[0] = from
  let n = 1
  for (let k = 0; k < n && n < most; k++) {
    const col = all[k] % w
    for (let q = col === w - 1 ? 1 : 0; q < 4; q++) {
      const j = all[k] + (q === 0 ? 1 : q === 1 ? -1 : q === 2 ? w : -w)
      if ((q !== 1 || col > 0) && j >= 0 && j < floor.length && !marks.has(j) && floor[j] < level && wet[j] === 0 && floor[j] + uneven(j, w) < level) {
        marks.put(j, n)
        all[n++] = j
      }
    }
  }
  return all.slice(0, n)
}

/* How deep water looks `off` cells within its shore that is `deep` there. */
export const depthAt = (off: number, deep: number): number => (off < 2 ? 1 : 1.6 + off * 0.42 + deep * 1.1)

/* How many cells each of these lies within the edge of them all. */
export function withinOf(cells: Int32Array, w: number): Uint8Array {
  const off = new Uint8Array(cells.length)
  const line = new Int32Array(cells.length)
  marks.wipe(cells.reduce((a, b) => Math.max(a, b), 0) + w + 1)
  cells.forEach((o, k) => marks.put(o, k))
  let n = 0
  cells.forEach((o, k) => {
    if (!marks.has(o + 1) || !marks.has(o - 1) || !marks.has(o + w) || !marks.has(o - w)) {
      off[k] = 1
      line[n++] = k
    }
  })
  for (let i = 0; i < n; i++) {
    const o = cells[line[i]]
    const d = Math.min(255, off[line[i]] + 1)
    for (let q = 0; q < 4; q++) {
      const j = marks.get(o + (q === 0 ? 1 : q === 1 ? -1 : q === 2 ? w : -w))
      if (j >= 0 && off[j] === 0) {
        off[j] = d
        line[n++] = j
      }
    }
  }
  return off
}

/* The cells of a lake that stands `level` high, or sinks from the next whole one to it: its hollow, with a shore that comes in and goes out, but not at its mouth. */
export function lakeAt(g: Relief, { col, row, level, mouth }: Lake): Int32Array {
  const top = Math.ceil(level)
  const all = hollowAt(g, Math.round(row) * g.w + Math.round(col), top)
  const off = withinOf(all, g.w)
  const most = Math.min(SHORE.most, off.reduce((a, b) => Math.max(a, b), 0) * SHORE.share) * (1 + (top - level) * SHORE.ebbs)
  return all.filter((o, k) => {
    const x = o % g.w
    const y = Math.floor(o / g.w)
    const near = clamp((Math.hypot(x - mouth.col, (y - mouth.row) / FORE) - SHORE.mouth) / SHORE.mouth)
    return off[k] > PUFF[((y * SHORE.fine * 1.3) & 255) * 256 + ((x * SHORE.fine) & 255)] * most * near
  })
}

/* 0 on these cells of a ground of `n`, 1 on all else: taken for water, it holds a lake that sinks within where it lay. */
export function beyondOf(n: number, cells: Int32Array): Uint8Array {
  const beyond = new Uint8Array(n).fill(1)
  cells.forEach((o) => (beyond[o] = 0))
  return beyond
}

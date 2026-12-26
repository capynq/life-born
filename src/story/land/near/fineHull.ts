import { packed, type RGB } from '../../base/math'
import { EDGE } from '../../paint/ship.constants'
import { HULL, NEAREST } from './near.constants'
import type { NearScreen, Sheet } from './nearScreen'

/* The colour of a place about her middle, in cells, and of a point for its dither, so many of them a cell. */
export type Ink = (x: number, y: number, i: number, j: number, fine: number) => RGB | null

/* What is to be drawn: `shape` tells how she lies, `key` that and how she is lit; `pose` is how she lies in numbers, 1 being as much as may be shown late; `slip` how far a column hangs lower. `inks` keeps her as she is at this moment. */
export interface Drawing {
  shape: string
  key: string
  pose: readonly number[]
  reach: number
  top: number
  low: number
  inks(): Ink
  slip(x: number): number
}

interface Table extends Sheet {
  readonly of: Drawing
  readonly ink: Ink
  readonly fine: number
  /* The corner from her middle, in points. */
  readonly left: number
  readonly top: number
  row: number
}

const LEVELS = Array.from({ length: NEAREST.foot - 1 }, (_, k) => k + 2)

const isLike = (a: Drawing, b: Drawing): boolean => a.pose.every((v, k) => Math.abs(v - b.pose[k]) < 1)

/* Her body from near, one for each fineness, some rows a frame: first the one that is looked at, then those the wheel may bring. While she turns the last one is seen till the next is whole; one begun is always finished, or she would never be there. */
export class FineHull {
  private readonly made = new Map<number, Table>()
  private making: Table | null = null
  private lent: { from: Table; to: Table } | null = null

  /* False as long as there is none that fits. A frame that brings one over does no more. */
  paint(p: NearScreen, x: number, y: number, d: Drawing): boolean {
    const { lent } = this
    let has = this.like(d, p.fine)
    if (this.lent === lent && this.work(d, p) === p.fine) {
      has = this.made.get(p.fine)
    }
    if (has === undefined) {
      return false
    }
    p.blit(x, y, has.left, has.top, has)
    return true
  }

  /* The one for this fineness, or the nearest other one brought to it while that is made. */
  private like(d: Drawing, fine: number): Table | undefined {
    const own = this.made.get(fine)
    if (own !== undefined && isLike(own.of, d)) {
      return own
    }
    const others = [...this.made.values()].filter((t) => isLike(t.of, d))
    const [best] = others.sort((a, b) => Math.abs(a.fine - fine) - Math.abs(b.fine - fine))
    if (best !== undefined && (this.lent?.from !== best || this.lent.to.fine !== fine)) {
      this.lent = { from: best, to: brought(best, fine) }
    }
    return best === undefined ? undefined : this.lent?.to
  }

  /* One that is only lit in another way is made anew when it is looked at and the view rests. Tells which one is whole now. */
  private work(d: Drawing, { fine, close, until }: NearScreen): number | null {
    const { made } = this
    const seen = made.get(fine)?.of
    const stale = seen?.shape !== d.shape || (seen.key !== d.key && Number.isInteger(close))
    const wants = stale ? fine : LEVELS.find((k) => made.get(k)?.of.shape !== d.shape)
    if (wants === undefined) {
      return null
    }
    if (this.making?.fine !== wants || !isLike(this.making.of, d)) {
      this.making = begun(d, wants)
    }
    if (!goneOn(this.making, stale ? HULL.points : HULL.ahead, until)) {
      return null
    }
    made.set(wants, this.making)
    this.making = null
    return wants
  }
}

function brought(from: Table, fine: number): Table {
  const to = begun(from.of, fine)
  const by = from.fine / fine
  for (let j = 0; j < to.h; j++) {
    const row = Math.floor((j + 0.5) * by) * from.w
    for (let i = 0; i < to.w; i++) {
      to.cells[j * to.w + i] = from.cells[row + Math.floor((i + 0.5) * by)]
    }
  }
  return to
}

function begun(d: Drawing, fine: number): Table {
  const w = d.reach * 2 * fine
  const h = (d.low - d.top) * fine
  return { of: d, ink: d.inks(), fine, left: -d.reach * fine, top: d.top * fine, row: 0, w, h, cells: new Uint32Array(w * h) }
}

/* So many points at least, however little time there is: first her skin, then the line round it. */
function goneOn(t: Table, least: number, until: number): boolean {
  const wide = Math.max(1, Math.round(t.fine * HULL.rim))
  let done = 0
  do {
    if (t.row < t.h) {
      done += skin(t, t.row)
    } else {
      rimmed(t, wide, t.row - t.h, t.row - t.h + 1)
      done += t.w * RIMS
    }
    t.row++
  } while (t.row < t.h * 2 && (done < least || performance.now() < until))
  return t.row === t.h * 2
}

/* What a point of the line costs, and an empty one, to one of her skin. */
const RIMS = 0.03
const EMPTY = 0.05

function skin({ of, ink, w, fine, left, top, cells }: Table, j: number): number {
  let done = w * EMPTY
  for (let i = 0; i < w; i++) {
    const x = (left + i + 0.5) / fine - 0.5
    const at = top + j - Math.round(of.slip(x) * fine)
    const c = ink(x, (at + 0.5) / fine - 0.5, left + i, at, fine)
    if (c !== null) {
      cells[j * w + i] = packed(c[0], c[1], c[2])
      done++
    }
  }
  return done
}

const RIM = ((Math.round(0.8 * 255) << 24) | (packed(EDGE[0], EDGE[1], EDGE[2]) & 0xffffff)) >>> 0

/* A dark line round it, so many points wide; in these rows of it. */
export function rimmed({ w, h, cells }: Sheet, wide: number, from = 0, to = h): void {
  for (let j = from; j < to; j++) {
    for (let i = 0; i < w; i++) {
      const o = j * w + i
      if (cells[o] !== 0) {
        continue
      }
      for (let k = 1; k <= wide && cells[o] === 0; k++) {
        if ((i >= k && cells[o - k] >>> 24 === 255) || (i + k < w && cells[o + k] >>> 24 === 255) || (j >= k && cells[o - k * w] >>> 24 === 255) || (j + k < h && cells[o + k * w] >>> 24 === 255)) {
          cells[o] = RIM
        }
      }
    }
  }
}

import { blended, clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Ground } from '../ground/ground'
import type { Patch, View } from './groundView'
import { layRow } from './layGround'

/* Clouds, waves and green go over the kept picture row by row, the whole of it once in so many seconds; after a while away it catches up by no more than this share a frame. */
const KEEP = { sweep: 0.2, most: 0.25, all: 2.5, beside: 48, off: 24 } as const

/* How far the laying of one ground has come: the next row where one looks, the next of the whole, and how much is still to do. */
interface Page {
  t: number
  seen: number
  all: number
  due: number
}

/* The rows that were laid anew last: so many from `first` on, and from `r1` over again at `r0`. */
export interface Swept {
  first: number
  many: number
  r0: number
  r1: number
}

/* The part of the ground one looks at, in its own cells. */
interface Part {
  c0: number
  c1: number
  r0: number
  r1: number
}

/* The ground stands still, so its picture is kept and only copied to the page. What moves on it, moves slowly: that is laid anew a few rows at a time. */
export class KeptGround {
  private readonly pages = new WeakMap<Ground, Page>()
  private cols = new Int32Array(0)
  private readonly swept: Swept = { first: 0, many: 0, r0: 0, r1: 1 }

  /* `show` below 1 lets it come through what is behind it; `slow` is how much less often what moves on it is laid anew. */
  paint(p: Screen, g: Ground, v: View, t: number, patches: readonly Patch[], show = 1, slow = 1): void {
    this.renew(p, g, v, t, patches, slow)
    if (v.z === 1 && show >= 1) {
      copy(p, g, v)
    } else {
      this.through(p, g, v, show)
    }
  }

  /* What moves on it, a few rows further. */
  renew(p: Screen, g: Ground, v: View, t: number, patches: readonly Patch[], slow = 1): Swept {
    const { c0, c1, r0, r1 } = partOf(p, g, v)
    const life = patches.filter((k) => k.r > 1)
    const page = this.pages.get(g) ?? { t, seen: r0, all: 0, due: 1 }
    this.pages.set(g, page)
    const gone = Math.max(0, t - page.t)
    page.t = t
    page.due = Math.min(1, page.due + gone / (KEEP.sweep * slow))
    const high = r1 - r0
    const rows = Math.ceil(Math.min(page.due, KEEP.most / slow) * high)
    page.due -= rows / Math.max(1, high)
    Object.assign(this.swept, { first: page.seen >= r0 && page.seen < r1 - 1 ? page.seen + 1 : r0, many: rows, r0, r1 })
    for (let k = 0; k < rows; k++) {
      page.seen = page.seen >= r0 && page.seen < r1 - 1 ? page.seen + 1 : r0
      layRow(g, page.seen, c0, c1, t, life)
    }
    const others = Math.ceil(Math.min(0.05, gone / (KEEP.all * slow)) * g.h)
    for (let k = 0; k < others; k++) {
      page.all = (page.all + 1) % g.h
      layRow(g, page.all, 0, g.w, t, life)
    }
    return this.swept
  }

  /* Larger or smaller than it is, or half seen. */
  private through(p: Screen, g: Ground, v: View, show: number): void {
    const { w, h, px32 } = p
    if (this.cols.length !== w) {
      this.cols = new Int32Array(w)
    }
    const { cols } = this
    const share = Math.round(show * 256)
    for (let i = 0; i < w; i++) {
      const col = Math.floor(v.cx + (i - v.sx) / v.z)
      cols[i] = col >= 0 && col < g.w ? col : -1
    }
    for (let j = 0; j < h; j++) {
      const row = Math.floor(v.cy + (j - v.sy) / v.z)
      if (row < 0 || row >= g.h) {
        continue
      }
      for (let i = 0; i < w; i++) {
        if (cols[i] >= 0) {
          const ink = g.ink[row * g.w + cols[i]]
          px32[j * w + i] = share < 256 ? blended(px32[j * w + i], ink, share) : ink
        }
      }
    }
  }
}

function partOf(p: Screen, g: Ground, v: View): Part {
  const col = (i: number, off: number): number => clamp(Math.floor(v.cx + (i - v.sx) / v.z) + off, 0, g.w)
  const row = (j: number, off: number): number => clamp(Math.floor(v.cy + (j - v.sy) / v.z) + off, 0, g.h)
  return { c0: col(0, -KEEP.beside), c1: col(p.w, KEEP.beside), r0: row(0, -KEEP.off), r1: row(p.h, KEEP.off) }
}

/* Row by row as it is. */
function copy(p: Screen, g: Ground, v: View): void {
  const left = Math.floor(v.cx - v.sx)
  const from = Math.max(0, -left)
  const to = Math.min(p.w, g.w - left)
  for (let j = 0; j < p.h; j++) {
    const row = Math.floor(v.cy + j - v.sy)
    if (row >= 0 && row < g.h && to > from) {
      p.px32.set(g.ink.subarray(row * g.w + left + from, row * g.w + left + to), j * p.w + from)
    }
  }
}

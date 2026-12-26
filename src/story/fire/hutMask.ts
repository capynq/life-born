import { hash } from '../base/math'
import type { Ground } from '../land/ground/ground'
import { inHut } from '../village/homes'
import { topOf } from '../village/folk/fires'
import type { Hut } from '../village/village'

/* The cells of the ground's picture a house covers, and how many cells of it are over each; `keeps` is false where nothing is left once it has burnt down. */
export interface HutMask {
  i: Int16Array
  j: Int16Array
  top: Int16Array
  keeps: Uint8Array
  n: number
}

const kept = new WeakMap<Hut, HutMask>()

/* Made once for each house. */
export function maskOf(g: Ground, hut: Hut): HutMask {
  const was = kept.get(hut)
  if (was !== undefined) {
    return was
  }
  const high = topOf(hut)
  const half = Math.ceil(Math.max(hut.hw, hut.hd) + 10)
  const cells: [number, number, number, number][] = []
  for (let c = Math.round(hut.col) - half; c <= hut.col + half; c++) {
    let top = Infinity
    /* What still stands is a broken edge of the walls. */
    const left = hut.floor + hut.posts + hut.wall * (0.15 + 0.75 * hash(Math.floor(c / 3), hut.seed))
    for (let r = Math.max(0, Math.round(hut.row - high - half)); r <= hut.row + half && r < g.h; r++) {
      if (c < 0 || c >= g.w) {
        continue
      }
      const o = g.cell[r * g.w + c]
      const at = { col: o % g.w, row: Math.floor(o / g.w) }
      if (g.floor[o] > 0 && inHut(hut, at, 1.5)) {
        top = Math.min(top, r)
        cells.push([c, r, top, at.row - r < left ? 1 : 0])
      }
    }
  }
  const out: HutMask = { i: Int16Array.from(cells, (k) => k[0]), j: Int16Array.from(cells, (k) => k[1]), top: Int16Array.from(cells, (k) => k[2]), keeps: Uint8Array.from(cells, (k) => k[3]), n: cells.length }
  kept.set(hut, out)
  return out
}

import { wrapDelta } from '../../sim/period'
import { CIV } from '../../systems/civ/config'
import type { LightGraph } from '../../systems/civ/graph'

const CELL_SPAN = 4194304

/* The model's neighbour columns are a pure function of the graph's inputs, so a snapshot leaves them out: they are defined non-enumerable, which structuredClone and the save codec skip, and rebuilt from the saved inputs on the first read after a restore. */
export function hide<T extends object>(target: T, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, configurable: true, enumerable: false })
}

export function emptyGraph(): LightGraph {
  const g = { n: 0, x: new Float64Array(0), y: new Float64Array(0), rich: new Float64Array(0), galaxy: new Int32Array(0), sys: new Int32Array(0), period: 0, galaxySize: new Map<number, number>(), open: new Uint8Array(0) } as unknown as LightGraph
  linkNeighbours(g, new Uint8Array(0))
  return g
}

interface Grid {
  cx: Int32Array
  cy: Int32Array
  nx: number
  wrap: boolean
  bucketOf: Map<number, number>
  start: Int32Array
  members: Int32Array
}

/* The listed lights by cell (cell side about `reach`, wrapped on the periodic box), as one CSR table: bucket b holds members[start[b]..start[b + 1]], in index order. */
function gridOf(g: LightGraph, listed: Uint8Array, reach: number): Grid {
  const n = g.n
  const cx = new Int32Array(n)
  const cy = new Int32Array(n)
  const bucket = new Int32Array(n)
  const period = g.period
  const wrap = period > 0
  const nx = wrap ? Math.max(3, Math.floor(period / reach)) : CELL_SPAN
  const size = wrap ? period / nx : reach
  const bucketOf = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    if (listed[i] !== 1) {
      continue
    }
    if (wrap) {
      cx[i] = Math.min(nx - 1, Math.floor((((g.x[i] % period) + period) % period) / size))
      cy[i] = Math.min(nx - 1, Math.floor((((g.y[i] % period) + period) % period) / size))
    } else {
      cx[i] = Math.floor(g.x[i] / size) + CELL_SPAN / 2
      cy[i] = Math.floor(g.y[i] / size) + CELL_SPAN / 2
    }
    const key = cy[i] * nx + cx[i]
    let b = bucketOf.get(key)
    if (b === undefined) {
      b = bucketOf.size
      bucketOf.set(key, b)
    }
    bucket[i] = b
  }
  const start = new Int32Array(bucketOf.size + 1)
  for (let i = 0; i < n; i++) {
    if (listed[i] === 1) {
      start[bucket[i] + 1]++
    }
  }
  for (let b = 0; b < bucketOf.size; b++) {
    start[b + 1] += start[b]
  }
  const fill = start.slice(0, bucketOf.size)
  const members = new Int32Array(start[bucketOf.size])
  for (let i = 0; i < n; i++) {
    if (listed[i] === 1) {
      members[fill[bucket[i]]++] = i
    }
  }
  return { cx, cy, nx, wrap, bucketOf, start, members }
}

/* The forward half of the 3 x 3 cell stencil: with the cell itself (pairs i < j), every unordered pair of nearby lights is met once. */
const HALF_STENCIL = [
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const

interface Pairs {
  a: Int32Array
  b: Int32Array
  d: Float64Array
  count: number
}

function grow(p: Pairs): void {
  const room = p.a.length * 2
  const na = new Int32Array(room)
  const nb = new Int32Array(room)
  const nd = new Float64Array(room)
  na.set(p.a)
  nb.set(p.b)
  nd.set(p.d)
  p.a = na
  p.b = nb
  p.d = nd
}

/* The pairs (i in one run of members, j in another, or later in the same run) within reach. */
function pairRun(x: Float64Array, y: Float64Array, period: number, reach: number, members: Int32Array, from: number, to: number, oFrom: number, oTo: number, same: boolean, out: Pairs): void {
  for (let p = from; p < to; p++) {
    const i = members[p]
    const xi = x[i]
    const yi = y[i]
    for (let q = same ? p + 1 : oFrom; q < oTo; q++) {
      const j = members[q]
      const dx = period > 0 ? wrapDelta(x[j] - xi, period) : x[j] - xi
      const dy = period > 0 ? wrapDelta(y[j] - yi, period) : y[j] - yi
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d > reach) {
        continue
      }
      if (out.count === out.a.length) {
        grow(out)
      }
      out.a[out.count] = i
      out.b[out.count] = j
      out.d[out.count] = d
      out.count++
    }
  }
}

/* Every pair of listed lights within reach, once, with its distance. wrapDelta is odd for any pair within reach, so d(i, j) is d(j, i) to the bit. */
function pairsOf(g: LightGraph, grid: Grid, reach: number): Pairs {
  const { x, y, period } = g
  const { nx, wrap, bucketOf, start, members } = grid
  const out: Pairs = { a: new Int32Array(4096), b: new Int32Array(4096), d: new Float64Array(4096), count: 0 }
  for (const [key, cell] of bucketOf) {
    const cx = key % nx
    const cy = (key - cx) / nx
    const from = start[cell]
    const to = start[cell + 1]
    pairRun(x, y, period, reach, members, from, to, from, to, true, out)
    for (const [ox, oy] of HALF_STENCIL) {
      let gx = cx + ox
      let gy = cy + oy
      if (wrap) {
        gx = (gx + nx) % nx
        gy = (gy + nx) % nx
      }
      const other = bucketOf.get(gy * nx + gx)
      if (other !== undefined && other !== cell) {
        pairRun(x, y, period, reach, members, from, to, start[other], start[other + 1], false, out)
      }
    }
  }
  return out
}

/* Sorts one list in place by distance, then index: insertion sort for short lists, a merge sort through scratch for long ones. */
function sortList(d: Float64Array, j: Int32Array, from: number, to: number, td: Float64Array, tj: Int32Array): void {
  if (to - from <= 32) {
    for (let a = from + 1; a < to; a++) {
      const dv = d[a]
      const jv = j[a]
      let b = a - 1
      while (b >= from && (d[b] > dv || (d[b] === dv && j[b] > jv))) {
        d[b + 1] = d[b]
        j[b + 1] = j[b]
        b--
      }
      d[b + 1] = dv
      j[b + 1] = jv
    }
    return
  }
  const mid = (from + to) >> 1
  sortList(d, j, from, mid, td, tj)
  sortList(d, j, mid, to, td, tj)
  let p = from
  let q = mid
  let o = from
  while (p < mid && q < to) {
    if (d[q] < d[p] || (d[q] === d[p] && j[q] < j[p])) {
      td[o] = d[q]
      tj[o++] = j[q++]
    } else {
      td[o] = d[p]
      tj[o++] = j[p++]
    }
  }
  while (p < mid) {
    td[o] = d[p]
    tj[o++] = j[p++]
  }
  while (q < to) {
    td[o] = d[q]
    tj[o++] = j[q++]
  }
  d.set(td.subarray(from, to), from)
  j.set(tj.subarray(from, to), from)
}

/* The neighbour columns over the listed lights: every other listed light within reach, sorted by (distance, index), as buildGraph gives them; a light that is not listed has no neighbours and is no one's. Arrays are sized to the graph's capacity, so a light added before the next build starts with an empty list. */
export function linkNeighbours(g: LightGraph, listed: Uint8Array, reach: number = CIV.reach): void {
  const cap = g.x.length
  const n = g.n
  const pairs = pairsOf(g, gridOf(g, listed, reach), reach)
  const nStart = new Int32Array(cap + 1)
  for (let p = 0; p < pairs.count; p++) {
    nStart[pairs.a[p] + 1]++
    nStart[pairs.b[p] + 1]++
  }
  for (let i = 0; i < cap; i++) {
    nStart[i + 1] += nStart[i]
  }
  const total = nStart[n]
  const fill = nStart.slice(0, n)
  const idx = new Int32Array(total)
  const dist = new Float64Array(total)
  for (let p = 0; p < pairs.count; p++) {
    const i = pairs.a[p]
    const j = pairs.b[p]
    const d = pairs.d[p]
    idx[fill[i]] = j
    dist[fill[i]++] = d
    idx[fill[j]] = i
    dist[fill[j]++] = d
  }
  const td = new Float64Array(total)
  const tj = new Int32Array(total)
  for (let i = 0; i < n; i++) {
    sortList(dist, idx, nStart[i], nStart[i + 1], td, tj)
  }
  const nDist = dist
  const nNear = new Float64Array(total)
  const scale = CIV.distScale
  for (let e = 0; e < total; e++) {
    nNear[e] = Math.exp(-nDist[e] / scale)
  }
  hide(g, 'nStart', nStart)
  hide(g, 'nIdx', idx)
  hide(g, 'nDist', nDist)
  hide(g, 'nNear', nNear)
  const richW = new Float64Array(cap)
  const rich3 = new Float64Array(cap)
  const rich = g.rich
  const pow = CIV.richPow
  for (let i = 0; i < n; i++) {
    richW[i] = Math.pow(rich[i], pow)
    rich3[i] = rich[i] * rich[i] * rich[i]
  }
  hide(g, 'richW', richW)
  hide(g, 'rich3', rich3)
}

import type { Bodies } from './bodies'
import { within } from './spatialHashPrimitives'

/* Keys pack a cell as row * n + column in 32 bits, so this path serves boxes up to 65535 cells across; wider boxes keep the hashed walk. */
export const SWEEP_MAX_CELLS = 65535
const DIGIT_BITS = 12
const DIGIT_MASK = (1 << DIGIT_BITS) - 1

/* The pairs of the last sweep as body indices, [0, count) of i and j; the arrays are replaced when they grow. */
export const swept = { i: new Int32Array(1024), j: new Int32Array(1024) }
let found = 0

function emit(i: number, j: number): void {
  if (found === swept.i.length) {
    const nextI = new Int32Array(2 * found)
    const nextJ = new Int32Array(2 * found)
    nextI.set(swept.i)
    nextJ.set(swept.j)
    swept.i = nextI
    swept.j = nextJ
  }
  swept.i[found] = i
  swept.j[found] = j
  found++
}

let keys = new Uint32Array(0)
let nextKeys = new Uint32Array(0)
let order = new Int32Array(0)
let nextOrder = new Int32Array(0)
let sortedX = new Float64Array(0)
let sortedY = new Float64Array(0)
let sortedR = new Float64Array(0)
const counts = new Int32Array(1 << DIGIT_BITS)

function reserve(count: number): void {
  if (keys.length >= count) {
    return
  }
  const capacity = Math.max(64, count, keys.length * 2)
  keys = new Uint32Array(capacity)
  nextKeys = new Uint32Array(capacity)
  order = new Int32Array(capacity)
  nextOrder = new Int32Array(capacity)
  sortedX = new Float64Array(capacity)
  sortedY = new Float64Array(capacity)
  sortedR = new Float64Array(capacity)
}

/* Stable LSD radix sort by cell key, enough 12-bit passes to cover every key below `cells`. */
function sortByCell(count: number, cells: number): void {
  for (let shift = 0; shift < 32 && 2 ** shift < cells; shift += DIGIT_BITS) {
    counts.fill(0)
    for (let s = 0; s < count; s++) {
      counts[(keys[s] >>> shift) & DIGIT_MASK]++
    }
    let sum = 0
    for (let d = 0; d <= DIGIT_MASK; d++) {
      const c = counts[d]
      counts[d] = sum
      sum += c
    }
    for (let s = 0; s < count; s++) {
      const key = keys[s]
      const at = counts[(key >>> shift) & DIGIT_MASK]++
      nextKeys[at] = key
      nextOrder[at] = order[s]
    }
    const swapKeys = keys
    keys = nextKeys
    nextKeys = swapKeys
    const swapOrder = order
    order = nextOrder
    nextOrder = swapOrder
  }
}

/* wrapDelta with its 0.49-period bound hoisted: the same separation bit for bit */
function nearest(d: number, size: number, seam: number): number {
  return d < seam && d > -seam ? d : d - size * Math.round(d / size)
}

function pairsBetween(first: number, last: number, from: number, to: number, size: number): void {
  const seam = 0.49 * size
  for (let p = first; p < last; p++) {
    const xi = sortedX[p]
    const yi = sortedY[p]
    const ri = sortedR[p]
    for (let q = from; q < to; q++) {
      const reach = ri + sortedR[q]
      const dx = nearest(xi - sortedX[q], size, seam)
      if (!(Math.abs(dx) < reach)) {
        continue
      }
      const dy = nearest(yi - sortedY[q], size, seam)
      if (Math.abs(dy) < reach && within(dx, dy, reach)) {
        emit(order[p], order[q])
      }
    }
  }
}

function pairsWithinCell(first: number, last: number, size: number): void {
  const seam = 0.49 * size
  for (let p = first; p < last; p++) {
    const xi = sortedX[p]
    const yi = sortedY[p]
    const ri = sortedR[p]
    for (let q = p + 1; q < last; q++) {
      const reach = ri + sortedR[q]
      const dx = nearest(xi - sortedX[q], size, seam)
      if (!(Math.abs(dx) < reach)) {
        continue
      }
      const dy = nearest(yi - sortedY[q], size, seam)
      if (Math.abs(dy) < reach && within(dx, dy, reach)) {
        emit(order[p], order[q])
      }
    }
  }
}

function lowerBound(count: number, key: number): number {
  let lo = 0
  let hi = count
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid] < key) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

function pairsWithKey(first: number, last: number, count: number, key: number, size: number): void {
  const from = lowerBound(count, key)
  let to = from
  while (to < count && keys[to] === key) {
    to++
  }
  if (to > from) {
    pairsBetween(first, last, from, to, size)
  }
}

/* Pairs among the small bodies of a periodic box n >= 3 cells across, with the bodies sorted by cell instead of hashed. A pair is tested at the sum of the two radii, or at twice `halfReach` for every pair when that is given; the pairs land in `swept` and the count is returned. Each occupied cell meets itself, its right neighbour and the three cells of the row above it; that half of the eight neighbours pairs every two adjacent cells once, as the hashed walk's four forward neighbours do, and the overlap test is symmetric, so the pairs are the hashed walk's. Inside the box the right neighbour is the next key and the row above is one key range found by a pointer that only moves forward; cells on the last column or row look their neighbours up across the seam. */
export function sweepWrappedPairs(b: Bodies, smalls: Int32Array, count: number, cellX: Float64Array, cellY: Float64Array, n: number, size: number, halfReach = -1): number {
  found = 0
  reserve(count)
  for (let s = 0; s < count; s++) {
    const i = smalls[s]
    keys[s] = cellY[i] * n + cellX[i]
    order[s] = i
  }
  sortByCell(count, n * n)
  const { x, y, radius } = b
  for (let s = 0; s < count; s++) {
    const i = order[s]
    sortedX[s] = x[i]
    sortedY[s] = y[i]
    sortedR[s] = halfReach < 0 ? radius[i] : halfReach
  }
  let above = 0
  let aboveEnd = 0
  for (let first = 0; first < count; ) {
    const key = keys[first]
    let last = first + 1
    while (last < count && keys[last] === key) {
      last++
    }
    if (last - first > 1) {
      pairsWithinCell(first, last, size)
    }
    const cy = Math.floor(key / n)
    const cx = key - cy * n
    if (cx >= 1 && cx <= n - 2 && cy <= n - 2) {
      let right = last
      while (right < count && keys[right] === key + 1) {
        right++
      }
      if (right > last) {
        pairsBetween(first, last, last, right, size)
      }
      const low = key + n - 1
      const high = key + n + 2
      while (above < count && keys[above] < low) {
        above++
      }
      if (aboveEnd < above) {
        aboveEnd = above
      }
      while (aboveEnd < count && keys[aboveEnd] < high) {
        aboveEnd++
      }
      if (aboveEnd > above) {
        pairsBetween(first, last, above, aboveEnd, size)
      }
    } else {
      const right = cx + 1 === n ? 0 : cx + 1
      const left = cx === 0 ? n - 1 : cx - 1
      const up = cy + 1 === n ? 0 : cy + 1
      pairsWithKey(first, last, count, cy * n + right, size)
      pairsWithKey(first, last, count, up * n + left, size)
      pairsWithKey(first, last, count, up * n + cx, size)
      pairsWithKey(first, last, count, up * n + right, size)
    }
    first = last
  }
  return found
}

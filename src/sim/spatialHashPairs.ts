import type { SpatialHash } from './spatialHash'
import { COUNTING_SLACK, KEY_SCALE, ensureFloat64, ensureInt32, ensureUint32 } from './spatialHashPrimitives'

function countingSortedPairs(h: SpatialHash, result: Uint32Array, m: number, maxId: number): Uint32Array {
  const a = h.pairA
  const bb = h.pairB
  const size = maxId + 2
  h.hist = ensureInt32(h.hist, size)
  h.scratch = ensureUint32(h.scratch, m)
  h.order = ensureUint32(h.order, m)
  const hist = h.hist
  const byB = h.scratch
  const order = h.order
  hist.fill(0, 0, size)
  for (let k = 0; k < m; k++) {
    hist[bb[k] + 1]++
  }
  for (let v = 1; v < size; v++) {
    hist[v] += hist[v - 1]
  }
  for (let k = 0; k < m; k++) {
    byB[hist[bb[k]]++] = k
  }
  hist.fill(0, 0, size)
  for (let k = 0; k < m; k++) {
    hist[a[k] + 1]++
  }
  for (let v = 1; v < size; v++) {
    hist[v] += hist[v - 1]
  }
  for (let t = 0; t < m; t++) {
    const p = byB[t]
    order[hist[a[p]]++] = p
  }
  for (let k = 0; k < m; k++) {
    const p = order[k]
    result[2 * k] = a[p]
    result[2 * k + 1] = bb[p]
  }
  return result
}

export function sortedPairs(h: SpatialHash): Uint32Array {
  const m = h.pairCount
  const a = h.pairA
  const bb = h.pairB
  const result = new Uint32Array(m * 2)
  let maxB = 0
  for (let k = 0; k < m; k++) {
    if (bb[k] > maxB) {
      maxB = bb[k]
    }
  }
  if (maxB <= 2 * m + COUNTING_SLACK) {
    return countingSortedPairs(h, result, m, maxB)
  }
  if (maxB < KEY_SCALE) {
    h.keys = ensureFloat64(h.keys, m)
    const keys = h.keys.subarray(0, m)
    for (let k = 0; k < m; k++) {
      keys[k] = a[k] * KEY_SCALE + bb[k]
    }
    keys.sort()
    for (let k = 0; k < m; k++) {
      const key = keys[k]
      const first = Math.floor(key / KEY_SCALE)
      result[2 * k] = first
      result[2 * k + 1] = key - first * KEY_SCALE
    }
    return result
  }
  h.order = ensureUint32(h.order, m)
  const order = h.order.subarray(0, m)
  for (let k = 0; k < m; k++) {
    order[k] = k
  }
  order.sort((p, q) => a[p] - a[q] || bb[p] - bb[q])
  for (let k = 0; k < m; k++) {
    const p = order[k]
    result[2 * k] = a[p]
    result[2 * k + 1] = bb[p]
  }
  return result
}

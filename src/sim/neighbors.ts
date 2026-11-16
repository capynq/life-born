import type { Bodies } from './bodies'

export function pairsWithin(b: Bodies, include: (i: number) => boolean, distance: number): Uint32Array {
  const members: number[] = []
  for (let i = 0; i < b.count; i++) {
    if (include(i)) {
      members.push(i)
    }
  }
  const m = members.length
  const cellX = new Float64Array(m)
  const cellY = new Float64Array(m)
  for (let k = 0; k < m; k++) {
    cellX[k] = Math.floor(b.x[members[k]] / distance)
    cellY[k] = Math.floor(b.y[members[k]] / distance)
  }

  const order = Array.from({ length: m }, (_, k) => k)
  order.sort((p, q) => cellX[p] - cellX[q] || cellY[p] - cellY[q] || p - q)
  const sortedX = new Float64Array(m)
  const sortedY = new Float64Array(m)
  for (let p = 0; p < m; p++) {
    sortedX[p] = cellX[order[p]]
    sortedY[p] = cellY[order[p]]
  }

  const firstAtOrAfter = (cx: number, cy: number): number => {
    let lo = 0
    let hi = m
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (sortedX[mid] < cx || (sortedX[mid] === cx && sortedY[mid] < cy)) {
        lo = mid + 1
      } else {
        hi = mid
      }
    }
    return lo
  }

  const out: number[] = []
  const found: number[] = []
  for (let k = 0; k < m; k++) {
    const i = members[k]
    found.length = 0
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const cx = cellX[k] + dx
        const cy = cellY[k] + dy
        for (let p = firstAtOrAfter(cx, cy); p < m && sortedX[p] === cx && sortedY[p] === cy; p++) {
          const j = members[order[p]]
          if (j > i && Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < distance) {
            found.push(j)
          }
        }
      }
    }
    found.sort((p, q) => p - q)
    for (const j of found) {
      out.push(i, j)
    }
  }
  return Uint32Array.from(out)
}

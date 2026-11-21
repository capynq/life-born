import type { BarnesHutGravity } from './barnesHut'
import type { Bodies } from './bodies'
import { accumulate } from './barnesHutKernels'
import { gather, walk } from './barnesHutWalk'

export function stageDue(s: BarnesHutGravity, n: number, mask: Uint8Array): void {
  if (s.dueBuffer.length < n) {
    s.dueBuffer = new Uint8Array(n)
  }
  s.dueBuffer.set(mask.subarray(0, n))
}

export function evaluateDue(s: BarnesHutGravity, b: Bodies, G: number, softening: number, ax: Float64Array, ay: Float64Array): void {
  const n = b.count
  const { x, y, mass } = b
  const due = s.dueBuffer
  const eps2 = softening * softening
  const m = s.massiveCount
  s.lastInteractions = 0
  if (m > 0) {
    let dueMassive = 0
    for (let p = 0; p < m; p++) {
      if (due[s.orderA[p]] !== 0) {
        dueMassive++
      }
    }
    if (s.pool !== null && dueMassive >= s.parallelMinMassive / 2 && n <= s.outAx.length && s.pool.run(s, G, eps2, true)) {
      const outAx = s.outAx
      const outAy = s.outAy
      const order = s.orderA
      for (let p = 0; p < m; p++) {
        const i = order[p]
        if (due[i] !== 0) {
          ax[i] = outAx[i]
          ay[i] = outAy[i]
        }
      }
      for (let l = 0; l < s.leafCount; l++) {
        s.lastInteractions += s.leafCost[l]
      }
    } else {
      solveLeavesDue(s, 0, s.leafCount, G, eps2, ax, ay, due)
    }
  }
  const table = s.mixed ? s.kindEps2 : null
  for (let i = 0; i < n; i++) {
    if (due[i] !== 0 && !(mass[i] > 0)) {
      walk(s, x[i], x[i], y[i], y[i])
      gather(s)
      s.lastInteractions += s.listNodeCount + s.rangeBodyCount
      accumulate(s, x[i], y[i], -1, G, table === null ? eps2 : table[b.kind[i]])
      ax[i] = s.accX
      ay[i] = s.accY
    }
  }
}

export function solveLeavesDue(s: BarnesHutGravity, from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array, mask: Uint8Array): void {
  const order = s.orderA
  for (let l = from; l < to; l++) {
    const leaf = s.leafNodes[l]
    const start = s.nodeStart[leaf]
    const end = s.nodeEnd[leaf]
    let active = false
    for (let p = start; p < end; p++) {
      if (mask[order[p]] !== 0) {
        active = true
        break
      }
    }
    if (!active) {
      s.leafCost[l] = 0
      continue
    }
    const cost = solveGroup(s, start, end, G, eps2, ax, ay, order, mask)
    s.leafCost[l] = cost
    s.lastInteractions += cost
  }
}

export function evaluateAll(s: BarnesHutGravity, b: Bodies, G: number, softening: number): void {
  const n = b.count
  const { x, y, mass, ax, ay } = b
  ax.fill(0, 0, n)
  ay.fill(0, 0, n)
  s.lastInteractions = 0
  const m = s.massiveCount
  if (m === 0) {
    return
  }
  const eps2 = softening * softening
  const order = s.orderA
  const table = s.mixed ? s.kindEps2 : null
  let freeDone = false
  if (s.grouped) {
    const pooling = s.pool !== null && m >= s.parallelMinMassive && n <= s.outAx.length
    let free = 0
    if (pooling) {
      for (let i = 0; i < n; i++) {
        if (!(mass[i] > 0)) {
          s.freeX[free] = x[i]
          s.freeY[free] = y[i]
          s.freeE[free] = table === null ? eps2 : table[b.kind[i]]
          s.freeIndex[free] = i
          free++
        }
      }
    }
    if (pooling && s.pool !== null && s.pool.run(s, G, eps2, false, free)) {
      const outAx = s.outAx
      const outAy = s.outAy
      let interactions = 0
      for (let p = 0; p < m; p++) {
        const i = order[p]
        ax[i] = outAx[i]
        ay[i] = outAy[i]
      }
      for (let f = 0; f < free; f++) {
        const i = s.freeIndex[f]
        ax[i] = outAx[i]
        ay[i] = outAy[i]
      }
      freeDone = true
      for (let l = 0; l < s.leafCount; l++) {
        interactions += s.leafCost[l]
      }
      s.lastInteractions = interactions
    } else {
      s.lastInteractions = 0
      solveLeaves(s, 0, s.leafCount, G, eps2, ax, ay)
    }
  } else {
    for (let p = 0; p < m; p++) {
      s.lastInteractions += solveGroup(s, p, p + 1, G, eps2, ax, ay, order, null)
    }
  }
  if (freeDone) {
    return
  }
  for (let i = 0; i < n; i++) {
    if (!(mass[i] > 0)) {
      walk(s, x[i], x[i], y[i], y[i])
      gather(s)
      s.lastInteractions += s.listNodeCount + s.rangeBodyCount
      accumulate(s, x[i], y[i], -1, G, table === null ? eps2 : table[b.kind[i]])
      ax[i] = s.accX
      ay[i] = s.accY
    }
  }
}

export function solveLeaves(s: BarnesHutGravity, from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array): void {
  const order = s.orderA
  for (let l = from; l < to; l++) {
    const leaf = s.leafNodes[l]
    const cost = solveGroup(s, s.nodeStart[leaf], s.nodeEnd[leaf], G, eps2, ax, ay, order, null)
    s.leafCost[l] = cost
    s.lastInteractions += cost
  }
}

function solveGroup(
  s: BarnesHutGravity,
  start: number,
  end: number,
  G: number,
  eps2: number,
  ax: Float64Array,
  ay: Float64Array,
  order: Int32Array,
  mask: Uint8Array | null,
): number {
  const xs = s.sortedX
  const ys = s.sortedY
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let p = start; p < end; p++) {
    minX = Math.min(minX, xs[p])
    maxX = Math.max(maxX, xs[p])
    minY = Math.min(minY, ys[p])
    maxY = Math.max(maxY, ys[p])
  }
  walk(s, minX, maxX, minY, maxY)
  gather(s)
  const es = s.mixed ? s.sortedE : null
  let count = 0
  for (let p = start; p < end; p++) {
    const i = order[p]
    if (mask !== null && mask[i] === 0) {
      continue
    }
    accumulate(s, xs[p], ys[p], p, G, es === null ? eps2 : es[p])
    ax[i] = s.accX
    ay[i] = s.accY
    count++
  }
  return (s.listNodeCount + s.rangeBodyCount) * count
}

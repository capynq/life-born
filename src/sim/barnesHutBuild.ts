import type { BarnesHutGravity } from './barnesHut'
import type { Bodies } from './bodies'
import { BOX_PADDING, KEY_BITS, KEY_MAX, KEY_SCALE, MIN_SPAN, RADIX_BUCKETS, RADIX_PASSES } from './barnesHutTypes'
import { allocateNodes, ensureBodies } from './barnesHutGrow'

function spreadBits(value: number): number {
  let x = value & 0xffff
  x = (x | (x << 8)) & 0x00ff00ff
  x = (x | (x << 4)) & 0x0f0f0f0f
  x = (x | (x << 2)) & 0x33333333
  x = (x | (x << 1)) & 0x55555555
  return x
}

function quantize(value: number): number {
  return Math.min(KEY_MAX, Math.max(0, Math.floor(value)))
}

export function buildTree(s: BarnesHutGravity, b: Bodies): void {
  const n = b.count
  const { x, y, mass } = b
  s.mixed = s.kindEps2 !== null
  s.nodeCount = 0
  s.leafCount = 0
  s.massiveCount = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      s.massiveCount++
      minX = Math.min(minX, x[i])
      maxX = Math.max(maxX, x[i])
      minY = Math.min(minY, y[i])
      maxY = Math.max(maxY, y[i])
    }
  }
  const m = s.massiveCount
  if (m === 0) {
    return
  }
  ensureBodies(s, m)
  if (s.periodic.on) {
    buildPeriodic(s, b)
    return
  }
  const span = Math.max(maxX - minX, maxY - minY, MIN_SPAN)
  const half = 0.5 * span * BOX_PADDING
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const scale = KEY_SCALE / (2 * half)
  const originX = cx - half
  const originY = cy - half
  let k = 0
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      s.keysA[k] = spreadBits(quantize((x[i] - originX) * scale)) | (spreadBits(quantize((y[i] - originY) * scale)) << 1)
      s.orderA[k] = i
      k++
    }
  }
  sortByKey(s, m)
  for (let p = 0; p < m; p++) {
    const i = s.orderA[p]
    s.sortedX[p] = x[i]
    s.sortedY[p] = y[i]
    s.sortedM[p] = mass[i]
  }
  stageSoftening(s, b, m)
  allocateNodes(s, 1)
  buildNode(s, 0, 0, m, 0, cx, cy, half)
}

function stageSoftening(s: BarnesHutGravity, b: Bodies, m: number): void {
  const table = s.kindEps2
  if (table === null) {
    return
  }
  const { kind } = b
  const order = s.orderA
  const sortedE = s.sortedE
  for (let p = 0; p < m; p++) {
    sortedE[p] = table[kind[order[p]]]
  }
}

function buildPeriodic(s: BarnesHutGravity, b: Bodies): void {
  const n = b.count
  const { x, y, mass } = b
  const m = s.massiveCount
  const { size, cx, cy } = s.periodic
  const half = 0.5 * size * BOX_PADDING
  const scale = KEY_SCALE / (2 * half)
  const originX = cx - half
  const originY = cy - half
  const lowX = cx - 0.5 * size
  const lowY = cy - 0.5 * size
  let k = 0
  for (let i = 0; i < n; i++) {
    if (mass[i] > 0) {
      const wx = x[i] - size * Math.floor((x[i] - lowX) / size)
      const wy = y[i] - size * Math.floor((y[i] - lowY) / size)
      s.keysA[k] = spreadBits(quantize((wx - originX) * scale)) | (spreadBits(quantize((wy - originY) * scale)) << 1)
      s.orderA[k] = i
      k++
    }
  }
  sortByKey(s, m)
  for (let p = 0; p < m; p++) {
    const i = s.orderA[p]
    s.sortedX[p] = x[i] - size * Math.floor((x[i] - lowX) / size)
    s.sortedY[p] = y[i] - size * Math.floor((y[i] - lowY) / size)
    s.sortedM[p] = mass[i]
  }
  stageSoftening(s, b, m)
  allocateNodes(s, 1)
  buildNode(s, 0, 0, m, 0, cx, cy, half)
}

function sortByKey(s: BarnesHutGravity, m: number): void {
  let keys = s.keysA
  let order = s.orderA
  let nextKeys = s.keysB
  let nextOrder = s.orderB
  const histogram = s.histogram
  for (let pass = 0; pass < RADIX_PASSES; pass++) {
    const shift = pass * 8
    histogram.fill(0)
    for (let i = 0; i < m; i++) {
      histogram[(keys[i] >>> shift) & (RADIX_BUCKETS - 1)]++
    }
    let total = 0
    for (let d = 0; d < RADIX_BUCKETS; d++) {
      const count = histogram[d]
      histogram[d] = total
      total += count
    }
    for (let i = 0; i < m; i++) {
      const key = keys[i]
      const pos = histogram[(key >>> shift) & (RADIX_BUCKETS - 1)]++
      nextKeys[pos] = key
      nextOrder[pos] = order[i]
    }
    const swapKeys = keys
    keys = nextKeys
    nextKeys = swapKeys
    const swapOrder = order
    order = nextOrder
    nextOrder = swapOrder
  }
}

function buildNode(s: BarnesHutGravity, node: number, start: number, end: number, level: number, cx: number, cy: number, half: number): void {
  s.nodeHalf[node] = half
  s.nodeCX[node] = cx
  s.nodeCY[node] = cy
  s.nodeStart[node] = start
  s.nodeEnd[node] = end
  s.nodeFirst[node] = -1
  if (end - start <= s.leafSize || level === KEY_BITS) {
    setLeaf(s, node, start, end, cx, cy)
    if (end > start) {
      s.leafNodes[s.leafCount++] = node
    }
    return
  }
  const first = allocateNodes(s, 4)
  s.nodeFirst[node] = first
  const shift = 2 * (KEY_BITS - 1 - level)
  const childHalf = half * 0.5
  const keys = s.keysA
  let pos = start
  for (let q = 0; q < 4; q++) {
    let e = pos
    while (e < end && ((keys[e] >>> shift) & 3) === q) {
      e++
    }
    buildNode(s, first + q, pos, e, level + 1, cx + (q & 1 ? childHalf : -childHalf), cy + (q & 2 ? childHalf : -childHalf), childHalf)
    pos = e
  }
  aggregate(s, node, first, cx, cy)
}

function setLeaf(s: BarnesHutGravity, node: number, start: number, end: number, cx: number, cy: number): void {
  const xs = s.sortedX
  const ys = s.sortedY
  const ms = s.sortedM
  let mass = 0
  let sx = 0
  let sy = 0
  for (let p = start; p < end; p++) {
    const m = ms[p]
    mass += m
    sx += m * xs[p]
    sy += m * ys[p]
  }
  const px = mass > 0 ? sx / mass : cx
  const py = mass > 0 ? sy / mass : cy
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let p = start; p < end; p++) {
    const m = ms[p]
    const dx = xs[p] - px
    const dy = ys[p] - py
    sxx += m * dx * dx
    sxy += m * dx * dy
    syy += m * dy * dy
  }
  s.nodeMass[node] = mass
  s.nodeX[node] = px
  s.nodeY[node] = py
  s.nodeSxx[node] = sxx
  s.nodeSxy[node] = sxy
  s.nodeSyy[node] = syy
  s.nodeOffset[node] = Math.hypot(px - cx, py - cy)
  if (s.mixed) {
    const es = s.sortedE
    let se = 0
    for (let p = start; p < end; p++) {
      se += ms[p] * es[p]
    }
    s.nodeE[node] = mass > 0 ? se / mass : 0
  }
}

function aggregate(s: BarnesHutGravity, node: number, first: number, cx: number, cy: number): void {
  const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy } = s
  let mass = 0
  let sx = 0
  let sy = 0
  for (let q = 0; q < 4; q++) {
    const c = first + q
    const mc = nodeMass[c]
    if (mc > 0) {
      mass += mc
      sx += mc * nodeX[c]
      sy += mc * nodeY[c]
    }
  }
  const px = mass > 0 ? sx / mass : cx
  const py = mass > 0 ? sy / mass : cy
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let q = 0; q < 4; q++) {
    const c = first + q
    const mc = nodeMass[c]
    if (mc > 0) {
      const dx = nodeX[c] - px
      const dy = nodeY[c] - py
      sxx += nodeSxx[c] + mc * dx * dx
      sxy += nodeSxy[c] + mc * dx * dy
      syy += nodeSyy[c] + mc * dy * dy
    }
  }
  nodeMass[node] = mass
  nodeX[node] = px
  nodeY[node] = py
  nodeSxx[node] = sxx
  nodeSxy[node] = sxy
  nodeSyy[node] = syy
  s.nodeOffset[node] = Math.hypot(px - cx, py - cy)
  if (s.mixed) {
    const nodeE = s.nodeE
    let se = 0
    for (let q = 0; q < 4; q++) {
      const c = first + q
      const mc = nodeMass[c]
      if (mc > 0) {
        se += mc * nodeE[c]
      }
    }
    nodeE[node] = mass > 0 ? se / mass : 0
  }
}

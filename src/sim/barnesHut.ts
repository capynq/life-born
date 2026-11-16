import type { Bodies } from './bodies'
import type { GravitySolver } from './gravity'

export interface BarnesHutOptions {
  leafSize?: number
  quadrupole?: boolean
  grouped?: boolean
}

const KEY_BITS = 16
const KEY_SCALE = 65536
const KEY_MAX = KEY_SCALE - 1
const RADIX_PASSES = 4
const RADIX_BUCKETS = 256
const BOX_PADDING = 1.0001
const MIN_SPAN = 1
const DEFAULT_LEAF_SIZE = 24
const DEFAULT_THETA = 1.3
const INITIAL_CAPACITY = 256
const STACK_SIZE = 4 * (KEY_BITS + 1) + 8

function grow<T extends Float64Array | Int32Array | Uint32Array>(source: T, capacity: number): T {
  const next = new (source.constructor as new (length: number) => T)(capacity)
  next.set(source)
  return next
}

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

export class BarnesHutGravity implements GravitySolver {
  lastInteractions = 0
  private readonly invTheta: number
  private readonly leafSize: number
  private readonly quadrupole: boolean
  private readonly grouped: boolean

  private nodeCapacity = 0
  private nodeCount = 0
  private leafCount = 0
  private massiveCount = 0
  private nodeX = new Float64Array(0)
  private nodeY = new Float64Array(0)
  private nodeMass = new Float64Array(0)
  private nodeSxx = new Float64Array(0)
  private nodeSxy = new Float64Array(0)
  private nodeSyy = new Float64Array(0)
  private nodeHalf = new Float64Array(0)
  private nodeOffset = new Float64Array(0)
  private nodeFirst = new Int32Array(0)
  private nodeStart = new Int32Array(0)
  private nodeEnd = new Int32Array(0)
  private leafNodes = new Int32Array(0)
  private listNodes = new Int32Array(0)
  private rangeStart = new Int32Array(0)
  private rangeEnd = new Int32Array(0)

  private bodyCapacity = 0
  private keysA = new Uint32Array(0)
  private keysB = new Uint32Array(0)
  private orderA = new Int32Array(0)
  private orderB = new Int32Array(0)
  private sortedX = new Float64Array(0)
  private sortedY = new Float64Array(0)
  private sortedM = new Float64Array(0)
  private readonly histogram = new Uint32Array(RADIX_BUCKETS)
  private readonly stack = new Int32Array(STACK_SIZE)
  private gatherX = new Float64Array(0)
  private gatherY = new Float64Array(0)
  private gatherM = new Float64Array(0)
  private gatherSxx = new Float64Array(0)
  private gatherSxy = new Float64Array(0)
  private gatherSyy = new Float64Array(0)

  private listNodeCount = 0
  private rangeCount = 0
  private rangeBodyCount = 0
  private accX = 0
  private accY = 0

  constructor(theta = DEFAULT_THETA, options: BarnesHutOptions = {}) {
    this.invTheta = theta > 0 ? 1 / theta : Infinity
    this.leafSize = Math.max(1, Math.floor(options.leafSize ?? DEFAULT_LEAF_SIZE))
    this.quadrupole = options.quadrupole ?? true
    this.grouped = options.grouped ?? true
  }

  compute(b: Bodies, G: number, softening: number): void {
    this.build(b)
    this.evaluate(b, G, softening)
  }

  build(b: Bodies): void {
    const n = b.count
    const { x, y, mass } = b
    this.nodeCount = 0
    this.leafCount = 0
    this.massiveCount = 0
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      if (mass[i] > 0) {
        this.massiveCount++
        minX = Math.min(minX, x[i])
        maxX = Math.max(maxX, x[i])
        minY = Math.min(minY, y[i])
        maxY = Math.max(maxY, y[i])
      }
    }
    const m = this.massiveCount
    if (m === 0) {
      return
    }
    this.ensureBodies(m)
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
        this.keysA[k] = spreadBits(quantize((x[i] - originX) * scale)) | (spreadBits(quantize((y[i] - originY) * scale)) << 1)
        this.orderA[k] = i
        k++
      }
    }
    this.sortByKey(m)
    for (let p = 0; p < m; p++) {
      const i = this.orderA[p]
      this.sortedX[p] = x[i]
      this.sortedY[p] = y[i]
      this.sortedM[p] = mass[i]
    }
    this.allocateNodes(1)
    this.buildNode(0, 0, m, 0, cx, cy, half)
  }

  private ensureBodies(m: number): void {
    if (m <= this.bodyCapacity) {
      return
    }
    const capacity = Math.max(INITIAL_CAPACITY, m)
    this.bodyCapacity = capacity
    this.keysA = new Uint32Array(capacity)
    this.keysB = new Uint32Array(capacity)
    this.orderA = new Int32Array(capacity)
    this.orderB = new Int32Array(capacity)
    this.sortedX = new Float64Array(capacity)
    this.sortedY = new Float64Array(capacity)
    this.sortedM = new Float64Array(capacity)
  }

  private sortByKey(m: number): void {
    let keys = this.keysA
    let order = this.orderA
    let nextKeys = this.keysB
    let nextOrder = this.orderB
    const histogram = this.histogram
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

  private allocateNodes(count: number): number {
    const first = this.nodeCount
    const needed = first + count
    if (needed > this.nodeCapacity) {
      this.growNodes(needed)
    }
    this.nodeCount = needed
    return first
  }

  private growNodes(needed: number): void {
    let capacity = Math.max(this.nodeCapacity, INITIAL_CAPACITY)
    while (capacity < needed) {
      capacity *= 2
    }
    this.nodeCapacity = capacity
    this.nodeX = grow(this.nodeX, capacity)
    this.nodeY = grow(this.nodeY, capacity)
    this.nodeMass = grow(this.nodeMass, capacity)
    this.nodeSxx = grow(this.nodeSxx, capacity)
    this.nodeSxy = grow(this.nodeSxy, capacity)
    this.nodeSyy = grow(this.nodeSyy, capacity)
    this.nodeHalf = grow(this.nodeHalf, capacity)
    this.nodeOffset = grow(this.nodeOffset, capacity)
    this.nodeFirst = grow(this.nodeFirst, capacity)
    this.nodeStart = grow(this.nodeStart, capacity)
    this.nodeEnd = grow(this.nodeEnd, capacity)
    this.leafNodes = grow(this.leafNodes, capacity)
    this.gatherX = grow(this.gatherX, capacity)
    this.gatherY = grow(this.gatherY, capacity)
    this.gatherM = grow(this.gatherM, capacity)
    this.gatherSxx = grow(this.gatherSxx, capacity)
    this.gatherSxy = grow(this.gatherSxy, capacity)
    this.gatherSyy = grow(this.gatherSyy, capacity)
    this.listNodes = grow(this.listNodes, capacity)
    this.rangeStart = grow(this.rangeStart, capacity)
    this.rangeEnd = grow(this.rangeEnd, capacity)
  }

  private buildNode(node: number, start: number, end: number, level: number, cx: number, cy: number, half: number): void {
    this.nodeHalf[node] = half
    this.nodeStart[node] = start
    this.nodeEnd[node] = end
    this.nodeFirst[node] = -1
    if (end - start <= this.leafSize || level === KEY_BITS) {
      this.setLeaf(node, start, end, cx, cy)
      if (end > start) {
        this.leafNodes[this.leafCount++] = node
      }
      return
    }
    const first = this.allocateNodes(4)
    this.nodeFirst[node] = first
    const shift = 2 * (KEY_BITS - 1 - level)
    const childHalf = half * 0.5
    const keys = this.keysA
    let pos = start
    for (let q = 0; q < 4; q++) {
      let e = pos
      while (e < end && ((keys[e] >>> shift) & 3) === q) {
        e++
      }
      this.buildNode(first + q, pos, e, level + 1, cx + (q & 1 ? childHalf : -childHalf), cy + (q & 2 ? childHalf : -childHalf), childHalf)
      pos = e
    }
    this.aggregate(node, first, cx, cy)
  }

  private setLeaf(node: number, start: number, end: number, cx: number, cy: number): void {
    const xs = this.sortedX
    const ys = this.sortedY
    const ms = this.sortedM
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
    this.nodeMass[node] = mass
    this.nodeX[node] = px
    this.nodeY[node] = py
    this.nodeSxx[node] = sxx
    this.nodeSxy[node] = sxy
    this.nodeSyy[node] = syy
    this.nodeOffset[node] = Math.hypot(px - cx, py - cy)
  }

  private aggregate(node: number, first: number, cx: number, cy: number): void {
    const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy } = this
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
    this.nodeOffset[node] = Math.hypot(px - cx, py - cy)
  }

  evaluate(b: Bodies, G: number, softening: number): void {
    const n = b.count
    const { x, y, mass, ax, ay } = b
    ax.fill(0, 0, n)
    ay.fill(0, 0, n)
    this.lastInteractions = 0
    const m = this.massiveCount
    if (m === 0) {
      return
    }
    const eps2 = softening * softening
    const order = this.orderA
    if (this.grouped) {
      for (let l = 0; l < this.leafCount; l++) {
        const leaf = this.leafNodes[l]
        this.solveGroup(this.nodeStart[leaf], this.nodeEnd[leaf], G, eps2, ax, ay, order)
      }
    } else {
      for (let p = 0; p < m; p++) {
        this.solveGroup(p, p + 1, G, eps2, ax, ay, order)
      }
    }
    for (let i = 0; i < n; i++) {
      if (!(mass[i] > 0)) {
        this.walk(x[i], x[i], y[i], y[i])
        this.gather()
        this.lastInteractions += this.listNodeCount + this.rangeBodyCount
        this.accumulate(x[i], y[i], -1, G, eps2)
        ax[i] = this.accX
        ay[i] = this.accY
      }
    }
  }

  private solveGroup(start: number, end: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array, order: Int32Array): void {
    const xs = this.sortedX
    const ys = this.sortedY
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
    this.walk(minX, maxX, minY, maxY)
    this.gather()
    this.lastInteractions += (this.listNodeCount + this.rangeBodyCount) * (end - start)
    for (let p = start; p < end; p++) {
      this.accumulate(xs[p], ys[p], p, G, eps2)
      ax[order[p]] = this.accX
      ay[order[p]] = this.accY
    }
  }

  private gather(): void {
    const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy, listNodes, gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy } = this
    for (let k = 0; k < this.listNodeCount; k++) {
      const v = listNodes[k]
      gatherX[k] = nodeX[v]
      gatherY[k] = nodeY[v]
      gatherM[k] = nodeMass[v]
      gatherSxx[k] = nodeSxx[v]
      gatherSxy[k] = nodeSxy[v]
      gatherSyy[k] = nodeSyy[v]
    }
  }

  private walk(minX: number, maxX: number, minY: number, maxY: number): void {
    const { nodeMass, nodeX, nodeY, nodeHalf, nodeOffset, nodeFirst, nodeStart, nodeEnd, listNodes, rangeStart, rangeEnd, stack, invTheta } = this
    let listCount = 0
    let ranges = 0
    let rangeBodies = 0
    let top = 0
    stack[top++] = 0
    while (top > 0) {
      const node = stack[--top]
      if (nodeMass[node] === 0) {
        continue
      }
      const px = nodeX[node]
      const py = nodeY[node]
      const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0
      const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0
      const lim = 2 * nodeHalf[node] * invTheta + nodeOffset[node]
      if (dx * dx + dy * dy > lim * lim) {
        listNodes[listCount++] = node
        continue
      }
      const first = nodeFirst[node]
      if (first === -1) {
        rangeStart[ranges] = nodeStart[node]
        rangeEnd[ranges] = nodeEnd[node]
        rangeBodies += nodeEnd[node] - nodeStart[node]
        ranges++
        continue
      }
      stack[top++] = first + 3
      stack[top++] = first + 2
      stack[top++] = first + 1
      stack[top++] = first
    }
    this.listNodeCount = listCount
    this.rangeCount = ranges
    this.rangeBodyCount = rangeBodies
  }

  private accumulate(xi: number, yi: number, self: number, G: number, eps2: number): void {
    const { gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, sortedX, sortedY, sortedM } = this
    const listCount = this.listNodeCount
    const ranges = this.rangeCount
    let axi = 0
    let ayi = 0
    const quadrupole = this.quadrupole
    for (let k = 0; k < listCount; k++) {
      const dx = gatherX[k] - xi
      const dy = gatherY[k] - yi
      const d2 = dx * dx + dy * dy
      const r2 = d2 + eps2
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * gatherM[k] * inv
      axi += f * dx
      ayi += f * dy
      if (quadrupole) {
        /* second-order Taylor term of the softened potential: a = G[(7.5 q C - 1.5 T B) d - 3 B S d], B = r2^-5/2, C = r2^-7/2 */
        const bq = inv / r2
        const cq = bq / r2
        const sxx = gatherSxx[k]
        const sxy = gatherSxy[k]
        const syy = gatherSyy[k]
        const sdx = sxx * dx + sxy * dy
        const sdy = sxy * dx + syy * dy
        const q = dx * sdx + dy * sdy
        const trace = sxx + syy
        const c = 7.5 * q * cq - 1.5 * trace * bq
        axi += G * (c * dx - 3 * sdx * bq)
        ayi += G * (c * dy - 3 * sdy * bq)
      }
    }
    for (let r = 0; r < ranges; r++) {
      for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
        if (j === self) {
          continue
        }
        const dx = sortedX[j] - xi
        const dy = sortedY[j] - yi
        const r2 = dx * dx + dy * dy + eps2
        const inv = 1 / (r2 * Math.sqrt(r2))
        const f = G * sortedM[j] * inv
        axi += f * dx
        ayi += f * dy
      }
    }
    this.accX = axi
    this.accY = ayi
  }
}

import type { Bodies } from './bodies'
import type { GravitySolver } from './gravity'
import type { GravityPool, SharedView } from './gravityPool'
import { partitionLeaves } from './partition'

export interface BarnesHutOptions {
  leafSize?: number
  quadrupole?: boolean
  grouped?: boolean
  shared?: boolean
  parallelMinMassive?: number
}

export interface SharedTreeArrays {
  nodeX: Float64Array
  nodeY: Float64Array
  nodeMass: Float64Array
  nodeSxx: Float64Array
  nodeSxy: Float64Array
  nodeSyy: Float64Array
  nodeHalf: Float64Array
  nodeOffset: Float64Array
  nodeFirst: Int32Array
  nodeStart: Int32Array
  nodeEnd: Int32Array
  leafNodes: Int32Array
  leafCost: Float64Array
  sortedX: Float64Array
  sortedY: Float64Array
  sortedM: Float64Array
  order: Int32Array
  nodeCX: Float64Array
  nodeCY: Float64Array
  sortedE: Float64Array
  nodeE: Float64Array
  freeX: Float64Array
  freeY: Float64Array
  freeE: Float64Array
  freeIndex: Int32Array
}

export interface PeriodicBox {
  on: boolean
  size: number
  cx: number
  cy: number
}

export const SHARED_NODE_CAPACITY = 32768
export const SHARED_BODY_CAPACITY = 8192

const KEY_BITS = 16
const KEY_SCALE = 65536
const KEY_MAX = KEY_SCALE - 1
const RADIX_PASSES = 4
const RADIX_BUCKETS = 256
const BOX_PADDING = 1.0001
const MIN_SPAN = 1
const DEFAULT_LEAF_SIZE = 24
const DEFAULT_THETA = 1.3
const DEFAULT_PARALLEL_MIN_MASSIVE = 600
const INITIAL_CAPACITY = 256
const STACK_SIZE = 4 * (KEY_BITS + 1) + 8

function copyGrow<T extends Float64Array | Int32Array>(source: T, capacity: number): T {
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

function sharedFloat64(length: number): Float64Array {
  return new Float64Array(new SharedArrayBuffer(length * Float64Array.BYTES_PER_ELEMENT))
}

function sharedInt32(length: number): Int32Array {
  return new Int32Array(new SharedArrayBuffer(length * Int32Array.BYTES_PER_ELEMENT))
}

function sharedUint8(length: number): Uint8Array {
  return new Uint8Array(new SharedArrayBuffer(length))
}

function sharedUint32(length: number): Uint32Array {
  return new Uint32Array(new SharedArrayBuffer(length * Uint32Array.BYTES_PER_ELEMENT))
}

export class BarnesHutGravity implements GravitySolver {
  lastInteractions = 0
  readonly theta: number
  private readonly invTheta: number
  private readonly leafSize: number
  private readonly quadrupole: boolean
  private readonly grouped: boolean
  private readonly shared: boolean
  private readonly parallelMinMassive: number
  private pool: GravityPool | null = null

  private nodeCapacity = 0
  private nodeCount = 0
  private leafCount = 0
  private massiveCount = 0
  private nodeX: Float64Array = new Float64Array(0)
  private nodeY: Float64Array = new Float64Array(0)
  private nodeMass: Float64Array = new Float64Array(0)
  private nodeSxx: Float64Array = new Float64Array(0)
  private nodeSxy: Float64Array = new Float64Array(0)
  private nodeSyy: Float64Array = new Float64Array(0)
  private nodeHalf: Float64Array = new Float64Array(0)
  private nodeOffset: Float64Array = new Float64Array(0)
  private nodeCX: Float64Array = new Float64Array(0)
  private nodeCY: Float64Array = new Float64Array(0)
  private nodeE: Float64Array = new Float64Array(0)
  private nodeFirst: Int32Array = new Int32Array(0)
  private nodeStart: Int32Array = new Int32Array(0)
  private nodeEnd: Int32Array = new Int32Array(0)
  private leafNodes: Int32Array = new Int32Array(0)
  private leafCost: Float64Array = new Float64Array(0)
  private listNodes: Int32Array = new Int32Array(0)
  private rangeStart: Int32Array = new Int32Array(0)
  private rangeEnd: Int32Array = new Int32Array(0)
  private listShiftX: Float64Array = new Float64Array(0)
  private listShiftY: Float64Array = new Float64Array(0)
  private rangeShiftX: Float64Array = new Float64Array(0)
  private rangeShiftY: Float64Array = new Float64Array(0)
  private rangeWrap: Int32Array = new Int32Array(0)
  /* a periodic box of side `size` centred on (cx, cy): the root cell is the box and every pull uses the nearest image */
  readonly periodic: PeriodicBox = { on: false, size: 0, cx: 0, cy: 0 }

  private bodyCapacity = 0
  private keysA: Uint32Array = new Uint32Array(0)
  private keysB: Uint32Array = new Uint32Array(0)
  private orderA: Int32Array = new Int32Array(0)
  private orderB: Int32Array = new Int32Array(0)
  private sortedX: Float64Array = new Float64Array(0)
  private sortedY: Float64Array = new Float64Array(0)
  private sortedM: Float64Array = new Float64Array(0)
  private sortedE: Float64Array = new Float64Array(0)
  /* massless receivers staged for the helper threads: position, softening and body index */
  private freeX: Float64Array = new Float64Array(0)
  private freeY: Float64Array = new Float64Array(0)
  private freeE: Float64Array = new Float64Array(0)
  private freeIndex: Int32Array = new Int32Array(0)
  /* Softening by kind: ε² per body kind, a pair softened by the larger ε² of the two (Newton's third law holds) and a node term by the larger of the receiver's ε² and the node's mass-weighted mean ε². A receiver at the table's largest ε² (`top`) sees that ε² in every term and runs the scalar loops. */
  private kindEps2: Float64Array | null = null
  private mixed = false
  private top = 0
  private outAx: Float64Array = new Float64Array(0)
  private outAy: Float64Array = new Float64Array(0)
  private dueBuffer: Uint8Array = new Uint8Array(0)
  private readonly histogram = new Uint32Array(RADIX_BUCKETS)
  private readonly stack = new Int32Array(STACK_SIZE)
  private gatherX: Float64Array = new Float64Array(0)
  private gatherY: Float64Array = new Float64Array(0)
  private gatherM: Float64Array = new Float64Array(0)
  private gatherSxx: Float64Array = new Float64Array(0)
  private gatherSxy: Float64Array = new Float64Array(0)
  private gatherSyy: Float64Array = new Float64Array(0)
  private gatherE: Float64Array = new Float64Array(0)

  private listNodeCount = 0
  private rangeCount = 0
  private rangeBodyCount = 0
  private accX = 0
  private accY = 0

  constructor(theta = DEFAULT_THETA, options: BarnesHutOptions = {}) {
    this.theta = theta
    this.invTheta = theta > 0 ? 1 / theta : Infinity
    this.leafSize = Math.max(1, Math.floor(options.leafSize ?? DEFAULT_LEAF_SIZE))
    this.quadrupole = options.quadrupole ?? true
    this.grouped = options.grouped ?? true
    this.shared = options.shared ?? false
    this.parallelMinMassive = options.parallelMinMassive ?? DEFAULT_PARALLEL_MIN_MASSIVE
    if (this.shared) {
      this.growNodes(SHARED_NODE_CAPACITY)
      this.ensureBodies(SHARED_BODY_CAPACITY)
      this.outAx = sharedFloat64(SHARED_BODY_CAPACITY)
      this.outAy = sharedFloat64(SHARED_BODY_CAPACITY)
      this.dueBuffer = sharedUint8(SHARED_BODY_CAPACITY)
      this.freeX = sharedFloat64(SHARED_BODY_CAPACITY)
      this.freeY = sharedFloat64(SHARED_BODY_CAPACITY)
      this.freeE = sharedFloat64(SHARED_BODY_CAPACITY)
      this.freeIndex = sharedInt32(SHARED_BODY_CAPACITY)
    }
  }

  get leafTotal(): number {
    return this.leafCount
  }

  leafBounds(parts: number, out: Int32Array): Int32Array {
    return partitionLeaves(this.leafNodes, this.nodeStart, this.nodeEnd, this.leafCount, parts, out)
  }

  attachPool(pool: GravityPool | null): void {
    this.pool = pool
  }

  sharedView(): SharedView {
    const tree: SharedTreeArrays = {
      nodeX: this.nodeX,
      nodeY: this.nodeY,
      nodeMass: this.nodeMass,
      nodeSxx: this.nodeSxx,
      nodeSxy: this.nodeSxy,
      nodeSyy: this.nodeSyy,
      nodeHalf: this.nodeHalf,
      nodeOffset: this.nodeOffset,
      nodeFirst: this.nodeFirst,
      nodeStart: this.nodeStart,
      nodeEnd: this.nodeEnd,
      leafNodes: this.leafNodes,
      leafCost: this.leafCost,
      sortedX: this.sortedX,
      sortedY: this.sortedY,
      sortedM: this.sortedM,
      order: this.orderA,
      nodeCX: this.nodeCX,
      nodeCY: this.nodeCY,
      sortedE: this.sortedE,
      nodeE: this.nodeE,
      freeX: this.freeX,
      freeY: this.freeY,
      freeE: this.freeE,
      freeIndex: this.freeIndex,
    }
    return { theta: this.theta, quadrupole: this.quadrupole, leafSize: this.leafSize, tree, outAx: this.outAx, outAy: this.outAy, due: this.dueBuffer }
  }

  adoptShared(view: SharedView): void {
    const t = view.tree
    this.nodeX = t.nodeX
    this.nodeY = t.nodeY
    this.nodeMass = t.nodeMass
    this.nodeSxx = t.nodeSxx
    this.nodeSxy = t.nodeSxy
    this.nodeSyy = t.nodeSyy
    this.nodeHalf = t.nodeHalf
    this.nodeOffset = t.nodeOffset
    this.nodeFirst = t.nodeFirst
    this.nodeStart = t.nodeStart
    this.nodeEnd = t.nodeEnd
    this.leafNodes = t.leafNodes
    this.leafCost = t.leafCost
    this.sortedX = t.sortedX
    this.sortedY = t.sortedY
    this.sortedM = t.sortedM
    this.orderA = t.order
    this.nodeCX = t.nodeCX
    this.nodeCY = t.nodeCY
    this.sortedE = t.sortedE
    this.nodeE = t.nodeE
    this.freeX = t.freeX
    this.freeY = t.freeY
    this.freeE = t.freeE
    this.freeIndex = t.freeIndex
    this.nodeCapacity = t.nodeX.length
    this.bodyCapacity = t.sortedX.length
    this.outAx = view.outAx
    this.outAy = view.outAy
    this.dueBuffer = view.due
    this.growScratch(this.nodeCapacity)
  }

  matches(view: SharedView): boolean {
    const t = view.tree
    return (
      t.nodeX === this.nodeX &&
      t.nodeY === this.nodeY &&
      t.nodeMass === this.nodeMass &&
      t.nodeSxx === this.nodeSxx &&
      t.nodeSxy === this.nodeSxy &&
      t.nodeSyy === this.nodeSyy &&
      t.nodeHalf === this.nodeHalf &&
      t.nodeOffset === this.nodeOffset &&
      t.nodeFirst === this.nodeFirst &&
      t.nodeStart === this.nodeStart &&
      t.nodeEnd === this.nodeEnd &&
      t.leafNodes === this.leafNodes &&
      t.leafCost === this.leafCost &&
      t.sortedX === this.sortedX &&
      t.sortedY === this.sortedY &&
      t.sortedM === this.sortedM &&
      t.order === this.orderA &&
      t.nodeCX === this.nodeCX &&
      t.nodeCY === this.nodeCY &&
      t.sortedE === this.sortedE &&
      t.nodeE === this.nodeE &&
      t.freeX === this.freeX &&
      t.freeY === this.freeY &&
      t.freeE === this.freeE &&
      t.freeIndex === this.freeIndex &&
      view.outAx === this.outAx &&
      view.outAy === this.outAy &&
      view.due === this.dueBuffer
    )
  }

  get kindSoftening(): Float64Array | null {
    return this.kindEps2
  }

  useKindSoftening(eps2ByKind: Float64Array | null): void {
    this.kindEps2 = eps2ByKind
    let top = 0
    if (eps2ByKind !== null) {
      for (let k = 0; k < eps2ByKind.length; k++) {
        top = Math.max(top, eps2ByKind[k])
      }
    }
    this.top = top
  }

  get pairMixed(): boolean {
    return this.mixed
  }

  get pairTop(): number {
    return this.top
  }

  /* a helper thread's copy of the main solver's softening mode; the per-body ε² arrive in the shared sortedE and nodeE */
  pairSoftening(mixed: boolean, top: number): void {
    this.mixed = mixed
    this.top = top
  }

  compute(b: Bodies, G: number, softening: number): void {
    this.build(b)
    this.evaluate(b, G, softening)
  }

  computeDue(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
    this.stageDue(b.count, mask)
    this.build(b)
    this.evaluateDue(b, G, softening, ax, ay)
  }

  solveRange(from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array, dueMode: boolean): void {
    if (dueMode) {
      this.solveLeavesDue(from, to, G, eps2, ax, ay, this.dueBuffer)
      return
    }
    this.solveLeaves(from, to, G, eps2, ax, ay)
  }

  /* Massless receivers [from, to) of the staged list, each walked alone exactly as the main thread would, written to ax/ay at its body index. */
  solveFree(from: number, to: number, G: number, ax: Float64Array, ay: Float64Array): void {
    for (let f = from; f < to; f++) {
      const xi = this.freeX[f]
      const yi = this.freeY[f]
      this.walk(xi, xi, yi, yi)
      this.gather()
      this.accumulate(xi, yi, -1, G, this.freeE[f])
      const i = this.freeIndex[f]
      ax[i] = this.accX
      ay[i] = this.accY
    }
  }

  private stageDue(n: number, mask: Uint8Array): void {
    if (this.dueBuffer.length < n) {
      this.dueBuffer = new Uint8Array(n)
    }
    this.dueBuffer.set(mask.subarray(0, n))
  }

  private evaluateDue(b: Bodies, G: number, softening: number, ax: Float64Array, ay: Float64Array): void {
    const n = b.count
    const { x, y, mass } = b
    const due = this.dueBuffer
    const eps2 = softening * softening
    const m = this.massiveCount
    this.lastInteractions = 0
    if (m > 0) {
      let dueMassive = 0
      for (let p = 0; p < m; p++) {
        if (due[this.orderA[p]] !== 0) {
          dueMassive++
        }
      }
      if (this.pool !== null && dueMassive >= this.parallelMinMassive / 2 && n <= this.outAx.length && this.pool.run(this, G, eps2, true)) {
        const outAx = this.outAx
        const outAy = this.outAy
        const order = this.orderA
        for (let p = 0; p < m; p++) {
          const i = order[p]
          if (due[i] !== 0) {
            ax[i] = outAx[i]
            ay[i] = outAy[i]
          }
        }
        for (let l = 0; l < this.leafCount; l++) {
          this.lastInteractions += this.leafCost[l]
        }
      } else {
        this.solveLeavesDue(0, this.leafCount, G, eps2, ax, ay, due)
      }
    }
    const table = this.mixed ? this.kindEps2 : null
    for (let i = 0; i < n; i++) {
      if (due[i] !== 0 && !(mass[i] > 0)) {
        this.walk(x[i], x[i], y[i], y[i])
        this.gather()
        this.lastInteractions += this.listNodeCount + this.rangeBodyCount
        this.accumulate(x[i], y[i], -1, G, table === null ? eps2 : table[b.kind[i]])
        ax[i] = this.accX
        ay[i] = this.accY
      }
    }
  }

  private solveLeavesDue(from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array, mask: Uint8Array): void {
    const order = this.orderA
    for (let l = from; l < to; l++) {
      const leaf = this.leafNodes[l]
      const start = this.nodeStart[leaf]
      const end = this.nodeEnd[leaf]
      let active = false
      for (let p = start; p < end; p++) {
        if (mask[order[p]] !== 0) {
          active = true
          break
        }
      }
      if (!active) {
        this.leafCost[l] = 0
        continue
      }
      const cost = this.solveGroup(start, end, G, eps2, ax, ay, order, mask)
      this.leafCost[l] = cost
      this.lastInteractions += cost
    }
  }

  build(b: Bodies): void {
    const n = b.count
    const { x, y, mass } = b
    this.mixed = this.kindEps2 !== null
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
    if (this.periodic.on) {
      this.buildPeriodic(b)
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
    this.stageSoftening(b, m)
    this.allocateNodes(1)
    this.buildNode(0, 0, m, 0, cx, cy, half)
  }

  private stageSoftening(b: Bodies, m: number): void {
    const table = this.kindEps2
    if (table === null) {
      return
    }
    const { kind } = b
    const order = this.orderA
    const sortedE = this.sortedE
    for (let p = 0; p < m; p++) {
      sortedE[p] = table[kind[order[p]]]
    }
  }

  private buildPeriodic(b: Bodies): void {
    const n = b.count
    const { x, y, mass } = b
    const m = this.massiveCount
    const { size, cx, cy } = this.periodic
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
        this.keysA[k] = spreadBits(quantize((wx - originX) * scale)) | (spreadBits(quantize((wy - originY) * scale)) << 1)
        this.orderA[k] = i
        k++
      }
    }
    this.sortByKey(m)
    for (let p = 0; p < m; p++) {
      const i = this.orderA[p]
      this.sortedX[p] = x[i] - size * Math.floor((x[i] - lowX) / size)
      this.sortedY[p] = y[i] - size * Math.floor((y[i] - lowY) / size)
      this.sortedM[p] = mass[i]
    }
    this.stageSoftening(b, m)
    this.allocateNodes(1)
    this.buildNode(0, 0, m, 0, cx, cy, half)
  }

  private ensureBodies(m: number): void {
    if (m <= this.bodyCapacity) {
      return
    }
    const capacity = Math.max(INITIAL_CAPACITY, m)
    this.bodyCapacity = capacity
    if (this.shared) {
      this.keysA = sharedUint32(capacity)
      this.keysB = sharedUint32(capacity)
      this.orderA = sharedInt32(capacity)
      this.orderB = sharedInt32(capacity)
      this.sortedX = sharedFloat64(capacity)
      this.sortedY = sharedFloat64(capacity)
      this.sortedM = sharedFloat64(capacity)
      this.sortedE = sharedFloat64(capacity)
      return
    }
    this.keysA = new Uint32Array(capacity)
    this.keysB = new Uint32Array(capacity)
    this.orderA = new Int32Array(capacity)
    this.orderB = new Int32Array(capacity)
    this.sortedX = new Float64Array(capacity)
    this.sortedY = new Float64Array(capacity)
    this.sortedM = new Float64Array(capacity)
    this.sortedE = new Float64Array(capacity)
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
    this.nodeX = this.growF64(this.nodeX, capacity)
    this.nodeY = this.growF64(this.nodeY, capacity)
    this.nodeMass = this.growF64(this.nodeMass, capacity)
    this.nodeSxx = this.growF64(this.nodeSxx, capacity)
    this.nodeSxy = this.growF64(this.nodeSxy, capacity)
    this.nodeSyy = this.growF64(this.nodeSyy, capacity)
    this.nodeHalf = this.growF64(this.nodeHalf, capacity)
    this.nodeOffset = this.growF64(this.nodeOffset, capacity)
    this.nodeCX = this.growF64(this.nodeCX, capacity)
    this.nodeCY = this.growF64(this.nodeCY, capacity)
    this.nodeE = this.growF64(this.nodeE, capacity)
    this.nodeFirst = this.growI32(this.nodeFirst, capacity)
    this.nodeStart = this.growI32(this.nodeStart, capacity)
    this.nodeEnd = this.growI32(this.nodeEnd, capacity)
    this.leafNodes = this.growI32(this.leafNodes, capacity)
    this.leafCost = this.growF64(this.leafCost, capacity)
    this.growScratch(capacity)
  }

  private growScratch(capacity: number): void {
    this.gatherX = copyGrow(this.gatherX, capacity)
    this.gatherY = copyGrow(this.gatherY, capacity)
    this.gatherM = copyGrow(this.gatherM, capacity)
    this.gatherSxx = copyGrow(this.gatherSxx, capacity)
    this.gatherSxy = copyGrow(this.gatherSxy, capacity)
    this.gatherSyy = copyGrow(this.gatherSyy, capacity)
    this.gatherE = copyGrow(this.gatherE, capacity)
    this.listNodes = copyGrow(this.listNodes, capacity)
    this.rangeStart = copyGrow(this.rangeStart, capacity)
    this.rangeEnd = copyGrow(this.rangeEnd, capacity)
    this.listShiftX = copyGrow(this.listShiftX, capacity)
    this.listShiftY = copyGrow(this.listShiftY, capacity)
    this.rangeShiftX = copyGrow(this.rangeShiftX, capacity)
    this.rangeShiftY = copyGrow(this.rangeShiftY, capacity)
    this.rangeWrap = copyGrow(this.rangeWrap, capacity)
  }

  private growF64(source: Float64Array, capacity: number): Float64Array {
    if (!this.shared) {
      return copyGrow(source, capacity)
    }
    const next = sharedFloat64(capacity)
    next.set(source)
    return next
  }

  private growI32(source: Int32Array, capacity: number): Int32Array {
    if (!this.shared) {
      return copyGrow(source, capacity)
    }
    const next = sharedInt32(capacity)
    next.set(source)
    return next
  }

  private buildNode(node: number, start: number, end: number, level: number, cx: number, cy: number, half: number): void {
    this.nodeHalf[node] = half
    this.nodeCX[node] = cx
    this.nodeCY[node] = cy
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
    if (this.mixed) {
      const es = this.sortedE
      let se = 0
      for (let p = start; p < end; p++) {
        se += ms[p] * es[p]
      }
      this.nodeE[node] = mass > 0 ? se / mass : 0
    }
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
    if (this.mixed) {
      const nodeE = this.nodeE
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
    const table = this.mixed ? this.kindEps2 : null
    let freeDone = false
    if (this.grouped) {
      const pooling = this.pool !== null && m >= this.parallelMinMassive && n <= this.outAx.length
      let free = 0
      if (pooling) {
        for (let i = 0; i < n; i++) {
          if (!(mass[i] > 0)) {
            this.freeX[free] = x[i]
            this.freeY[free] = y[i]
            this.freeE[free] = table === null ? eps2 : table[b.kind[i]]
            this.freeIndex[free] = i
            free++
          }
        }
      }
      if (pooling && this.pool !== null && this.pool.run(this, G, eps2, false, free)) {
        const outAx = this.outAx
        const outAy = this.outAy
        let interactions = 0
        for (let p = 0; p < m; p++) {
          const i = order[p]
          ax[i] = outAx[i]
          ay[i] = outAy[i]
        }
        for (let f = 0; f < free; f++) {
          const i = this.freeIndex[f]
          ax[i] = outAx[i]
          ay[i] = outAy[i]
        }
        freeDone = true
        for (let l = 0; l < this.leafCount; l++) {
          interactions += this.leafCost[l]
        }
        this.lastInteractions = interactions
      } else {
        this.lastInteractions = 0
        this.solveLeaves(0, this.leafCount, G, eps2, ax, ay)
      }
    } else {
      for (let p = 0; p < m; p++) {
        this.lastInteractions += this.solveGroup(p, p + 1, G, eps2, ax, ay, order, null)
      }
    }
    if (freeDone) {
      return
    }
    for (let i = 0; i < n; i++) {
      if (!(mass[i] > 0)) {
        this.walk(x[i], x[i], y[i], y[i])
        this.gather()
        this.lastInteractions += this.listNodeCount + this.rangeBodyCount
        this.accumulate(x[i], y[i], -1, G, table === null ? eps2 : table[b.kind[i]])
        ax[i] = this.accX
        ay[i] = this.accY
      }
    }
  }

  solveLeaves(from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array): void {
    const order = this.orderA
    for (let l = from; l < to; l++) {
      const leaf = this.leafNodes[l]
      const cost = this.solveGroup(this.nodeStart[leaf], this.nodeEnd[leaf], G, eps2, ax, ay, order, null)
      this.leafCost[l] = cost
      this.lastInteractions += cost
    }
  }

  private solveGroup(
    start: number,
    end: number,
    G: number,
    eps2: number,
    ax: Float64Array,
    ay: Float64Array,
    order: Int32Array,
    mask: Uint8Array | null,
  ): number {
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
    const es = this.mixed ? this.sortedE : null
    let count = 0
    for (let p = start; p < end; p++) {
      const i = order[p]
      if (mask !== null && mask[i] === 0) {
        continue
      }
      this.accumulate(xs[p], ys[p], p, G, es === null ? eps2 : es[p])
      ax[i] = this.accX
      ay[i] = this.accY
      count++
    }
    return (this.listNodeCount + this.rangeBodyCount) * count
  }

  private gather(): void {
    if (this.periodic.on) {
      this.gatherPeriodic()
      return
    }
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
    this.gatherSoftening()
  }

  private gatherSoftening(): void {
    if (!this.mixed) {
      return
    }
    const { nodeE, listNodes, gatherE } = this
    for (let k = 0; k < this.listNodeCount; k++) {
      gatherE[k] = nodeE[listNodes[k]]
    }
  }

  private walk(minX: number, maxX: number, minY: number, maxY: number): void {
    if (this.periodic.on) {
      this.walkPeriodic(minX, maxX, minY, maxY)
      return
    }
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
    if (this.mixed && eps2 < this.top) {
      if (this.periodic.on) {
        this.accumulatePeriodicMixed(xi, yi, self, G, eps2)
      } else {
        this.accumulateMixed(xi, yi, self, G, eps2)
      }
      return
    }
    if (this.periodic.on) {
      this.accumulatePeriodic(xi, yi, self, G, eps2)
      return
    }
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

  private gatherPeriodic(): void {
    const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy, listNodes, listShiftX, listShiftY, gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy } = this
    for (let k = 0; k < this.listNodeCount; k++) {
      const v = listNodes[k]
      gatherX[k] = nodeX[v] + listShiftX[k]
      gatherY[k] = nodeY[v] + listShiftY[k]
      gatherM[k] = nodeMass[v]
      gatherSxx[k] = nodeSxx[v]
      gatherSxy[k] = nodeSxy[v]
      gatherSyy[k] = nodeSyy[v]
    }
    this.gatherSoftening()
  }

  /* Minimum image about the group centre: an accepted node pulls from its centre of mass's nearest image; a leaf is shifted whole by its cell's nearest image, or pair by pair when its cell, widened by the group's half-extent, reaches past half the period. */
  private walkPeriodic(minX: number, maxX: number, minY: number, maxY: number): void {
    const { nodeMass, nodeX, nodeY, nodeHalf, nodeOffset, nodeFirst, nodeStart, nodeEnd, nodeCX, nodeCY, listNodes, listShiftX, listShiftY, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, stack, invTheta } = this
    const size = this.periodic.size
    const halfSize = 0.5 * size
    const gx = 0.5 * (minX + maxX)
    const gy = 0.5 * (minY + maxY)
    const ex = 0.5 * (maxX - minX)
    const ey = 0.5 * (maxY - minY)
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
      const mdx = nodeX[node] - gx
      const mdy = nodeY[node] - gy
      const mx = mdx > halfSize ? -size : mdx < -halfSize ? size : 0
      const my = mdy > halfSize ? -size : mdy < -halfSize ? size : 0
      const px = nodeX[node] + mx
      const py = nodeY[node] + my
      const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0
      const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0
      const lim = 2 * nodeHalf[node] * invTheta + nodeOffset[node]
      if (dx * dx + dy * dy > lim * lim) {
        listNodes[listCount] = node
        listShiftX[listCount] = mx
        listShiftY[listCount] = my
        listCount++
        continue
      }
      const first = nodeFirst[node]
      if (first === -1) {
        const h = nodeHalf[node]
        const cdx = nodeCX[node] - gx
        const cdy = nodeCY[node] - gy
        const sx = cdx > halfSize ? -size : cdx < -halfSize ? size : 0
        const sy = cdy > halfSize ? -size : cdy < -halfSize ? size : 0
        rangeStart[ranges] = nodeStart[node]
        rangeEnd[ranges] = nodeEnd[node]
        rangeShiftX[ranges] = sx
        rangeShiftY[ranges] = sy
        rangeWrap[ranges] = Math.abs(cdx + sx) + h + ex > halfSize || Math.abs(cdy + sy) + h + ey > halfSize ? 1 : 0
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

  private accumulatePeriodic(xi: number, yi: number, self: number, G: number, eps2: number): void {
    const { gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, sortedX, sortedY, sortedM } = this
    const size = this.periodic.size
    const invSize = 1 / size
    const listCount = this.listNodeCount
    const ranges = this.rangeCount
    let axi = 0
    let ayi = 0
    const quadrupole = this.quadrupole
    for (let k = 0; k < listCount; k++) {
      const dx = gatherX[k] - xi
      const dy = gatherY[k] - yi
      const r2 = dx * dx + dy * dy + eps2
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * gatherM[k] * inv
      axi += f * dx
      ayi += f * dy
      if (quadrupole) {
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
      const ox = rangeShiftX[r] - xi
      const oy = rangeShiftY[r] - yi
      const wrap = rangeWrap[r] === 1
      for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
        if (j === self) {
          continue
        }
        let dx = sortedX[j] + ox
        let dy = sortedY[j] + oy
        if (wrap) {
          dx = sortedX[j] - xi
          dy = sortedY[j] - yi
          dx -= size * Math.round(dx * invSize)
          dy -= size * Math.round(dy * invSize)
        }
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

  private accumulateMixed(xi: number, yi: number, self: number, G: number, ei: number): void {
    const { gatherX, gatherY, gatherM, gatherE, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, sortedX, sortedY, sortedM, sortedE } = this
    const listCount = this.listNodeCount
    const ranges = this.rangeCount
    let axi = 0
    let ayi = 0
    const quadrupole = this.quadrupole
    for (let k = 0; k < listCount; k++) {
      const dx = gatherX[k] - xi
      const dy = gatherY[k] - yi
      const ek = gatherE[k]
      const r2 = dx * dx + dy * dy + Math.max(ek, ei)
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * gatherM[k] * inv
      axi += f * dx
      ayi += f * dy
      if (quadrupole) {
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
        const ej = sortedE[j]
        const r2 = dx * dx + dy * dy + Math.max(ej, ei)
        const inv = 1 / (r2 * Math.sqrt(r2))
        const f = G * sortedM[j] * inv
        axi += f * dx
        ayi += f * dy
      }
    }
    this.accX = axi
    this.accY = ayi
  }

  private accumulatePeriodicMixed(xi: number, yi: number, self: number, G: number, ei: number): void {
    const { gatherX, gatherY, gatherM, gatherE, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, sortedX, sortedY, sortedM, sortedE } = this
    const size = this.periodic.size
    const invSize = 1 / size
    const listCount = this.listNodeCount
    const ranges = this.rangeCount
    let axi = 0
    let ayi = 0
    const quadrupole = this.quadrupole
    for (let k = 0; k < listCount; k++) {
      const dx = gatherX[k] - xi
      const dy = gatherY[k] - yi
      const ek = gatherE[k]
      const r2 = dx * dx + dy * dy + Math.max(ek, ei)
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * gatherM[k] * inv
      axi += f * dx
      ayi += f * dy
      if (quadrupole) {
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
      const ox = rangeShiftX[r] - xi
      const oy = rangeShiftY[r] - yi
      const wrap = rangeWrap[r] === 1
      for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
        if (j === self) {
          continue
        }
        let dx = sortedX[j] + ox
        let dy = sortedY[j] + oy
        if (wrap) {
          dx = sortedX[j] - xi
          dy = sortedY[j] - yi
          dx -= size * Math.round(dx * invSize)
          dy -= size * Math.round(dy * invSize)
        }
        const ej = sortedE[j]
        const r2 = dx * dx + dy * dy + Math.max(ej, ei)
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

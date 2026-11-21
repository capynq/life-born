import type { Bodies } from './bodies'
import type { GravitySolver } from './gravity'
import type { GravityPool } from './gravityPool'
import { partitionLeaves } from './partition'
import { SHARED_BODY_CAPACITY, SHARED_NODE_CAPACITY, type SharedTreeArrays, type SharedView } from './gravityLayout'
import { buildTree } from './barnesHutBuild'
import { ensureBodies, growNodes, growScratch } from './barnesHutGrow'
import { accumulate } from './barnesHutKernels'
import { evaluateAll, evaluateDue, solveLeaves, solveLeavesDue, stageDue } from './barnesHutSolve'
import { gather, walk } from './barnesHutWalk'
import { DEFAULT_LEAF_SIZE, DEFAULT_PARALLEL_MIN_MASSIVE, DEFAULT_THETA, RADIX_BUCKETS, STACK_SIZE, sharedFloat64, sharedInt32, sharedUint8, type BarnesHutOptions, type PeriodicBox } from './barnesHutTypes'

export { SHARED_BODY_CAPACITY, SHARED_NODE_CAPACITY, type SharedTreeArrays } from './gravityLayout'
export type { BarnesHutOptions, PeriodicBox } from './barnesHutTypes'

export class BarnesHutGravity implements GravitySolver {
  lastInteractions = 0
  readonly theta: number
  readonly invTheta: number
  readonly leafSize: number
  readonly quadrupole: boolean
  readonly grouped: boolean
  readonly shared: boolean
  readonly parallelMinMassive: number
  pool: GravityPool | null = null

  nodeCapacity = 0
  nodeCount = 0
  leafCount = 0
  massiveCount = 0
  nodeX: Float64Array = new Float64Array(0)
  nodeY: Float64Array = new Float64Array(0)
  nodeMass: Float64Array = new Float64Array(0)
  nodeSxx: Float64Array = new Float64Array(0)
  nodeSxy: Float64Array = new Float64Array(0)
  nodeSyy: Float64Array = new Float64Array(0)
  nodeHalf: Float64Array = new Float64Array(0)
  nodeOffset: Float64Array = new Float64Array(0)
  nodeCX: Float64Array = new Float64Array(0)
  nodeCY: Float64Array = new Float64Array(0)
  nodeE: Float64Array = new Float64Array(0)
  nodeFirst: Int32Array = new Int32Array(0)
  nodeStart: Int32Array = new Int32Array(0)
  nodeEnd: Int32Array = new Int32Array(0)
  leafNodes: Int32Array = new Int32Array(0)
  leafCost: Float64Array = new Float64Array(0)
  listNodes: Int32Array = new Int32Array(0)
  rangeStart: Int32Array = new Int32Array(0)
  rangeEnd: Int32Array = new Int32Array(0)
  listShiftX: Float64Array = new Float64Array(0)
  listShiftY: Float64Array = new Float64Array(0)
  rangeShiftX: Float64Array = new Float64Array(0)
  rangeShiftY: Float64Array = new Float64Array(0)
  rangeWrap: Int32Array = new Int32Array(0)
  /* a periodic box of side `size` centred on (cx, cy): the root cell is the box and every pull uses the nearest image */
  readonly periodic: PeriodicBox = { on: false, size: 0, cx: 0, cy: 0 }

  bodyCapacity = 0
  keysA: Uint32Array = new Uint32Array(0)
  keysB: Uint32Array = new Uint32Array(0)
  orderA: Int32Array = new Int32Array(0)
  orderB: Int32Array = new Int32Array(0)
  sortedX: Float64Array = new Float64Array(0)
  sortedY: Float64Array = new Float64Array(0)
  sortedM: Float64Array = new Float64Array(0)
  sortedE: Float64Array = new Float64Array(0)
  /* massless receivers staged for the helper threads: position, softening and body index */
  freeX: Float64Array = new Float64Array(0)
  freeY: Float64Array = new Float64Array(0)
  freeE: Float64Array = new Float64Array(0)
  freeIndex: Int32Array = new Int32Array(0)
  /* Softening by kind: ε² per body kind, a pair softened by the larger ε² of the two (Newton's third law holds) and a node term by the larger of the receiver's ε² and the node's mass-weighted mean ε². A receiver at the table's largest ε² (`top`) sees that ε² in every term and runs the scalar loops. */
  kindEps2: Float64Array | null = null
  mixed = false
  top = 0
  outAx: Float64Array = new Float64Array(0)
  outAy: Float64Array = new Float64Array(0)
  dueBuffer: Uint8Array = new Uint8Array(0)
  readonly histogram = new Uint32Array(RADIX_BUCKETS)
  readonly stack = new Int32Array(STACK_SIZE)
  gatherX: Float64Array = new Float64Array(0)
  gatherY: Float64Array = new Float64Array(0)
  gatherM: Float64Array = new Float64Array(0)
  gatherSxx: Float64Array = new Float64Array(0)
  gatherSxy: Float64Array = new Float64Array(0)
  gatherSyy: Float64Array = new Float64Array(0)
  gatherE: Float64Array = new Float64Array(0)

  listNodeCount = 0
  rangeCount = 0
  rangeBodyCount = 0
  accX = 0
  accY = 0

  constructor(theta = DEFAULT_THETA, options: BarnesHutOptions = {}) {
    this.theta = theta
    this.invTheta = theta > 0 ? 1 / theta : Infinity
    this.leafSize = Math.max(1, Math.floor(options.leafSize ?? DEFAULT_LEAF_SIZE))
    this.quadrupole = options.quadrupole ?? true
    this.grouped = options.grouped ?? true
    this.shared = options.shared ?? false
    this.parallelMinMassive = options.parallelMinMassive ?? DEFAULT_PARALLEL_MIN_MASSIVE
    if (this.shared) {
      growNodes(this, SHARED_NODE_CAPACITY)
      ensureBodies(this, SHARED_BODY_CAPACITY)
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
    growScratch(this, this.nodeCapacity)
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
    buildTree(this, b)
    evaluateAll(this, b, G, softening)
  }

  computeDue(b: Bodies, G: number, softening: number, mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
    stageDue(this, b.count, mask)
    buildTree(this, b)
    evaluateDue(this, b, G, softening, ax, ay)
  }

  solveRange(from: number, to: number, G: number, eps2: number, ax: Float64Array, ay: Float64Array, dueMode: boolean): void {
    if (dueMode) {
      solveLeavesDue(this, from, to, G, eps2, ax, ay, this.dueBuffer)
      return
    }
    solveLeaves(this, from, to, G, eps2, ax, ay)
  }

  /* Massless receivers [from, to) of the staged list, each walked alone exactly as the main thread would, written to ax/ay at its body index. */
  solveFree(from: number, to: number, G: number, ax: Float64Array, ay: Float64Array): void {
    for (let f = from; f < to; f++) {
      const xi = this.freeX[f]
      const yi = this.freeY[f]
      walk(this, xi, xi, yi, yi)
      gather(this)
      accumulate(this, xi, yi, -1, G, this.freeE[f])
      const i = this.freeIndex[f]
      ax[i] = this.accX
      ay[i] = this.accY
    }
  }

  build(b: Bodies): void {
    buildTree(this, b)
  }

  evaluate(b: Bodies, G: number, softening: number): void {
    evaluateAll(this, b, G, softening)
  }
}

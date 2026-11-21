import type { BarnesHutGravity } from './barnesHut'
import { INITIAL_CAPACITY, sharedFloat64, sharedInt32, sharedUint32 } from './barnesHutTypes'

function copyGrow<T extends Float64Array | Int32Array>(source: T, capacity: number): T {
  const next = new (source.constructor as new (length: number) => T)(capacity)
  next.set(source)
  return next
}

export function ensureBodies(s: BarnesHutGravity, m: number): void {
  if (m <= s.bodyCapacity) {
    return
  }
  const capacity = Math.max(INITIAL_CAPACITY, m)
  s.bodyCapacity = capacity
  if (s.shared) {
    s.keysA = sharedUint32(capacity)
    s.keysB = sharedUint32(capacity)
    s.orderA = sharedInt32(capacity)
    s.orderB = sharedInt32(capacity)
    s.sortedX = sharedFloat64(capacity)
    s.sortedY = sharedFloat64(capacity)
    s.sortedM = sharedFloat64(capacity)
    s.sortedE = sharedFloat64(capacity)
    return
  }
  s.keysA = new Uint32Array(capacity)
  s.keysB = new Uint32Array(capacity)
  s.orderA = new Int32Array(capacity)
  s.orderB = new Int32Array(capacity)
  s.sortedX = new Float64Array(capacity)
  s.sortedY = new Float64Array(capacity)
  s.sortedM = new Float64Array(capacity)
  s.sortedE = new Float64Array(capacity)
}

export function allocateNodes(s: BarnesHutGravity, count: number): number {
  const first = s.nodeCount
  const needed = first + count
  if (needed > s.nodeCapacity) {
    growNodes(s, needed)
  }
  s.nodeCount = needed
  return first
}

export function growNodes(s: BarnesHutGravity, needed: number): void {
  let capacity = Math.max(s.nodeCapacity, INITIAL_CAPACITY)
  while (capacity < needed) {
    capacity *= 2
  }
  s.nodeCapacity = capacity
  s.nodeX = growF64(s, s.nodeX, capacity)
  s.nodeY = growF64(s, s.nodeY, capacity)
  s.nodeMass = growF64(s, s.nodeMass, capacity)
  s.nodeSxx = growF64(s, s.nodeSxx, capacity)
  s.nodeSxy = growF64(s, s.nodeSxy, capacity)
  s.nodeSyy = growF64(s, s.nodeSyy, capacity)
  s.nodeHalf = growF64(s, s.nodeHalf, capacity)
  s.nodeOffset = growF64(s, s.nodeOffset, capacity)
  s.nodeCX = growF64(s, s.nodeCX, capacity)
  s.nodeCY = growF64(s, s.nodeCY, capacity)
  s.nodeE = growF64(s, s.nodeE, capacity)
  s.nodeFirst = growI32(s, s.nodeFirst, capacity)
  s.nodeStart = growI32(s, s.nodeStart, capacity)
  s.nodeEnd = growI32(s, s.nodeEnd, capacity)
  s.leafNodes = growI32(s, s.leafNodes, capacity)
  s.leafCost = growF64(s, s.leafCost, capacity)
  growScratch(s, capacity)
}

export function growScratch(s: BarnesHutGravity, capacity: number): void {
  s.gatherX = copyGrow(s.gatherX, capacity)
  s.gatherY = copyGrow(s.gatherY, capacity)
  s.gatherM = copyGrow(s.gatherM, capacity)
  s.gatherSxx = copyGrow(s.gatherSxx, capacity)
  s.gatherSxy = copyGrow(s.gatherSxy, capacity)
  s.gatherSyy = copyGrow(s.gatherSyy, capacity)
  s.gatherE = copyGrow(s.gatherE, capacity)
  s.listNodes = copyGrow(s.listNodes, capacity)
  s.rangeStart = copyGrow(s.rangeStart, capacity)
  s.rangeEnd = copyGrow(s.rangeEnd, capacity)
  s.listShiftX = copyGrow(s.listShiftX, capacity)
  s.listShiftY = copyGrow(s.listShiftY, capacity)
  s.rangeShiftX = copyGrow(s.rangeShiftX, capacity)
  s.rangeShiftY = copyGrow(s.rangeShiftY, capacity)
  s.rangeWrap = copyGrow(s.rangeWrap, capacity)
}

function growF64(s: BarnesHutGravity, source: Float64Array, capacity: number): Float64Array {
  if (!s.shared) {
    return copyGrow(source, capacity)
  }
  const next = sharedFloat64(capacity)
  next.set(source)
  return next
}

function growI32(s: BarnesHutGravity, source: Int32Array, capacity: number): Int32Array {
  if (!s.shared) {
    return copyGrow(source, capacity)
  }
  const next = sharedInt32(capacity)
  next.set(source)
  return next
}

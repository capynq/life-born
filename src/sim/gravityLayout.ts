export const MAX_HELPERS = 9
export const CTRL = { SEQ: 0, DONE: 1, READY: 2, FAILED: 3, STOP: 4, MODE: 5, NEXT: 6, LIMIT: 7, CHUNK: 8, LEAVES: 9 } as const
export const PARAM = { G: 0, EPS2: 1, PERIODIC: 2, SIZE: 3, CX: 4, CY: 5, MIXED: 6, TOP: 7 } as const
export const PARAM_LENGTH = 8
export const CTRL_LENGTH = CTRL.CHUNK + 2 * MAX_HELPERS
export const SHARED_NODE_CAPACITY = 32768
export const SHARED_BODY_CAPACITY = 8192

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

export interface SharedView {
  theta: number
  quadrupole: boolean
  leafSize: number
  tree: SharedTreeArrays
  outAx: Float64Array
  outAy: Float64Array
  due: Uint8Array
}

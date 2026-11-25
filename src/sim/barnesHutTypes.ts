export interface BarnesHutOptions {
  leafSize?: number
  quadrupole?: boolean
  grouped?: boolean
  shared?: boolean
  parallelMinMassive?: number
}

export interface PeriodicBox {
  on: boolean
  size: number
  cx: number
  cy: number
}

export const KEY_BITS = 16
export const KEY_SCALE = 65536
export const KEY_MAX = KEY_SCALE - 1
export const RADIX_PASSES = 4
export const RADIX_BUCKETS = 256
export const BOX_PADDING = 1.0001
export const MIN_SPAN = 1
export const DEFAULT_LEAF_SIZE = 24
export const DEFAULT_THETA = 1.4
export const DEFAULT_PARALLEL_MIN_MASSIVE = 600
export const INITIAL_CAPACITY = 256
export const STACK_SIZE = 4 * (KEY_BITS + 1) + 8

export function sharedFloat64(length: number): Float64Array {
  return new Float64Array(new SharedArrayBuffer(length * Float64Array.BYTES_PER_ELEMENT))
}

export function sharedInt32(length: number): Int32Array {
  return new Int32Array(new SharedArrayBuffer(length * Int32Array.BYTES_PER_ELEMENT))
}

export function sharedUint8(length: number): Uint8Array {
  return new Uint8Array(new SharedArrayBuffer(length))
}

export function sharedUint32(length: number): Uint32Array {
  return new Uint32Array(new SharedArrayBuffer(length * Uint32Array.BYTES_PER_ELEMENT))
}

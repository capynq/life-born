import type { Bodies } from './bodies'
import { wrapDelta } from './period'

export const MIN_TABLE = 16
export const EMPTY = -1
export const HASH_MUL_X = 0x9e3779b1
export const HASH_MUL_Y = 0x85ebca6b
export const KEY_SCALE = 2 ** 26
export const FORWARD_NEIGHBOURS = [1, -1, 1, 0, 1, 1, 0, 1]
export const COUNTING_SLACK = 16384

/* Relative margin on squared distances: clear of it the squared test agrees with Math.hypot(dx, dy) < reach, and near the edge the hypot itself decides, so the answer is exactly the hypot's. */
export const NEAR_EDGE = 1e-9

export function within(dx: number, dy: number, reach: number): boolean {
  const d2 = dx * dx + dy * dy
  const r2 = reach * reach
  if (d2 < r2 * (1 - NEAR_EDGE)) {
    return true
  }
  if (d2 > r2 * (1 + NEAR_EDGE)) {
    return false
  }
  return Math.hypot(dx, dy) < reach
}

export function overlaps(b: Bodies, i: number, j: number): boolean {
  const dx = b.x[i] - b.x[j]
  const dy = b.y[i] - b.y[j]
  const reach = b.radius[i] + b.radius[j]
  if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) {
    return false
  }
  return within(dx, dy, reach)
}

export function overlapsWrapped(b: Bodies, i: number, j: number, size: number): boolean {
  const dx = wrapDelta(b.x[i] - b.x[j], size)
  const dy = wrapDelta(b.y[i] - b.y[j], size)
  const reach = b.radius[i] + b.radius[j]
  if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) {
    return false
  }
  return within(dx, dy, reach)
}

export function capacityFor(current: number, needed: number): number {
  let capacity = Math.max(MIN_TABLE, current)
  while (capacity < needed) {
    capacity *= 2
  }
  return capacity
}

export function ensureInt32(current: Int32Array, needed: number): Int32Array {
  return current.length >= needed ? current : new Int32Array(capacityFor(current.length, needed))
}

export function ensureUint32(current: Uint32Array, needed: number): Uint32Array {
  return current.length >= needed ? current : new Uint32Array(capacityFor(current.length, needed))
}

export function ensureFloat64(current: Float64Array, needed: number): Float64Array {
  return current.length >= needed ? current : new Float64Array(capacityFor(current.length, needed))
}

export function cellHash(cx: number, cy: number): number {
  const h = Math.imul(cx | 0, HASH_MUL_X) ^ Math.imul(cy | 0, HASH_MUL_Y)
  return h ^ (h >>> 15)
}

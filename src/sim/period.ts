import type { Bodies } from './bodies'

export interface Period {
  size: number
  lowX: number
  lowY: number
}

/* Inside 0.49 of a period Math.round(d / size) is 0, so the fast path returns exactly what the full formula would. */
export function wrapDelta(d: number, size: number): number {
  return d < 0.49 * size && d > -0.49 * size ? d : d - size * Math.round(d / size)
}

export function wrapIndex(k: number, n: number): number {
  const r = k % n
  return r < 0 ? r + n : r
}

export function cellsAcross(size: number, cell: number): number {
  return Math.max(3, Math.floor(size / cell))
}

/* The image of coordinate `value` nearest `toward`, as toNearestImage would store it: unchanged inside 0.49 of a period. */
export function imageNear(value: number, toward: number, size: number): number {
  const d = toward - value
  return d >= 0.49 * size || d <= -0.49 * size ? value + size * Math.round(d / size) : value
}

/* Moves body j to its image nearest (x, y). Images of a body share its velocity, so this relabels the position and changes no physics. */
export function toNearestImage(b: Bodies, j: number, x: number, y: number, size: number): void {
  const dx = x - b.x[j]
  const dy = y - b.y[j]
  if (dx >= 0.49 * size || dx <= -0.49 * size) {
    b.x[j] += size * Math.round(dx / size)
  }
  if (dy >= 0.49 * size || dy <= -0.49 * size) {
    b.y[j] += size * Math.round(dy / size)
  }
}

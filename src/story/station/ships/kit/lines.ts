import { clamp } from '../../../base/math'

/* A soft line through places given from left to right, that never swings past them. */
export function curve(...pts: readonly (readonly [number, number])[]): (x: number) => number {
  const slope = pts.map(([x, y], k) => {
    if (k === 0 || k === pts.length - 1) {
      const [a, b] = k === 0 ? [pts[0], pts[1]] : [pts[k - 1], pts[k]]
      return (b[1] - a[1]) / (b[0] - a[0])
    }
    const [l, r] = [(y - pts[k - 1][1]) / (x - pts[k - 1][0]), (pts[k + 1][1] - y) / (pts[k + 1][0] - x)]
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r)
  })
  return (x) => {
    let k = 0
    while (k < pts.length - 2 && x > pts[k + 1][0]) {
      k++
    }
    const [[x0, y0], [x1, y1]] = [pts[k], pts[k + 1]]
    const w = x1 - x0
    const t = clamp((x - x0) / w)
    const [a, b] = [t * t * (3 - 2 * t), t * (1 - t)]
    return y0 + (y1 - y0) * a + w * b * (slope[k] * (1 - t) - slope[k + 1] * t)
  }
}

/* How a round nose opens over its first cells, 0 to 1; the larger `blunt`, the rounder it is. */
export const nosed = (x: number, x0: number, over: number, blunt: number): number => (x >= x0 + over ? 1 : Math.sqrt(Math.max(0, 1 - (1 - (x - x0) / over) ** 2)) ** (1 / blunt))

/* Ribs from one place to another, about so far from each other. */
export function ribsOf(x0: number, x1: number, by: number): number[] {
  const n = Math.max(2, Math.round((x1 - x0) / by))
  return Array.from({ length: n + 1 }, (_, k) => Math.round(x0 + ((x1 - x0) * k) / n))
}

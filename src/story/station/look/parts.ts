import { clamp, hash, type RGB } from '../../base/math'
import { EDGE, FRAME, PANE, PLATE, RAIL, SEAM, STAINED } from './look.constants'
import type { Plate } from './plate'
import { ball, bar, drum, flat, lumps, shadeOf } from './shapes'

type Torn = (x: number, y: number) => boolean

/* The skin of a round body of radius `r` about the row `mid`: hoops of plates, whose seams run round it, some of another make, and pits of an age beyond counting. */
export function skinOf(wide: number, r: number, salt: number, torn: Torn, mid = 0) {
  return (x: number, y: number): RGB | null => {
    if (torn(x, y)) {
      return null
    }
    const round = (Math.asin(clamp((y - mid + 0.5) / r, -1, 1)) + 2) * 2.6
    const hoop = Math.floor((x + 600) / wide)
    const at = round + hash(hoop, salt + 7) * 0.8
    const n = Math.floor(at) * 57 + hoop
    const c = hash(n, salt) > 0.84 || lumps(x, y, 12, salt + 3) > 0.76 ? shadeOf(STAINED, n, salt + 1) : shadeOf(PLATE, n, salt + 1)
    const step = 2.6 / (r * Math.max(0.2, Math.sqrt(1 - clamp((y - mid) / r, -0.98, 0.98) ** 2)))
    if ((x + 600) % wide < 1 || at % 1 < step) {
      return [c[0] * 0.42, c[1] * 0.42, c[2] * 0.48]
    }
    if ((x + 600) % wide < 3 && Math.floor(at * 9) % 3 === 0 && (at * 9) % 1 < 0.3) {
      return [c[0] * 0.6, c[1] * 0.6, c[2] * 0.65]
    }
    return hash(x * 7 + y * 1511, salt) > 0.99 ? FRAME[1] : c
  }
}

export const whole = (): boolean => false

/* A round window: a rim, and glass one cannot see through. */
export function porthole(p: Plate, x: number, y: number, r: number): void {
  ball(p, x, y, r + 2, () => FRAME[2])
  ball(p, x, y, r, (i, j) => (hash(Math.floor((i + j) / 3), 5) > 0.86 ? PANE[2] : [8, 12, 26]))
}

/* One sail of cells on a frame, seen aslant. (`a`, `b`) runs over it, from its foot up. */
export interface Sail { x: number; y: number; a: readonly [number, number]; b: readonly [number, number]; wide: number; high: number; salt: number; lost: number }

export function sail(p: Plate, q: Sail): void {
  const cross = q.a[0] * q.b[1] - q.a[1] * q.b[0]
  /* Its corners, and of that only what lies in the piece. */
  const [ax, ay, bx, by] = [q.a[0] * q.wide, q.a[1] * q.wide, q.b[0] * q.high, q.b[1] * q.high]
  const { left, top, w, h } = p.box
  const [i0, i1] = [Math.max(Math.min(0, ax, bx, ax + bx), left - q.x), Math.min(Math.max(0, ax, bx, ax + bx), left + w - q.x)].map(Math.floor)
  const [j0, j1] = [Math.max(Math.min(0, ay, by, ay + by), top - q.y), Math.min(Math.max(0, ay, by, ay + by), top + h - q.y)].map(Math.floor)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const a = (i * q.b[1] - j * q.b[0]) / cross
      const b = (j * q.a[0] - i * q.a[1]) / cross
      if (a < 0 || b < 0 || a >= q.wide || b >= q.high) {
        continue
      }
      const m = Math.floor(a / 7)
      const n = Math.floor(b / 6)
      const frame = a < 1 || b < 1 || a > q.wide - 1.2 || b > q.high - 1.2 || b % 30 < 1
      const gone = hash(Math.floor(a / 21) * 3 + Math.floor(b / 30) * 41, q.salt) < q.lost || hash(m * 7 + n * 131, q.salt + 1) < q.lost * 0.5
      if (frame) {
        p.put(q.x + i, q.y + j, FRAME[3], 0.3, -0.5, 0.7)
      } else if (!gone) {
        const line = a % 7 < 1 || b % 6 < 1
        p.put(q.x + i, q.y + j, line ? PANE[0] : PANE[hash(m + n * 17, q.salt + 2) > 0.82 ? 3 : 2], 0.55, -0.35, 0.75)
      } else if (a % 21 < 1) {
        p.put(q.x + i, q.y + j, FRAME[1], 0.3, -0.5, 0.7)
      }
    }
  }
}

/* Two rails with struts to and fro between them, along x about the row `y`. */
export function girder(p: Plate, x0: number, x1: number, y: number, half: number, step: number): void {
  const n = Math.max(1, Math.round((x1 - x0) / step))
  for (let k = 0; k < n; k++) {
    const [a, b] = [x0 + ((x1 - x0) * k) / n, x0 + ((x1 - x0) * (k + 1)) / n]
    const side = k % 2 === 0 ? 1 : -1
    bar(p, a, y - half * side, b, y + half * side, 2, FRAME[1])
    bar(p, a, y - half, a, y + half, 2, FRAME[1])
  }
  for (const e of [-half, half]) {
    bar(p, x0, y + e, x1, y + e, 4, FRAME[2])
  }
}

/* The clamp her tail stands in: `x` is its middle, `y` where one walks on it. */
export function claws(p: Plate, x: number, y: number): void {
  flat(p, { x0: x - 40, y0: y, x1: x + 40, y1: y + 5 }, (i) => ((i - x + 40) % 16 < 8 ? RAIL : FRAME[1]), 0, -0.7)
  for (const side of [-1, 1]) {
    bar(p, x + side * 37, y + 3, x + side * 40, y - 10, 3, FRAME[2])
    bar(p, x + side * 40, y - 10, x + side * 32, y - 16, 3, FRAME[3])
  }
}

/* A rail to hold on to, on small posts. */
export function rail(p: Plate, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 18) {
    bar(p, x, y, x, y + 5, 1, FRAME[2])
  }
  bar(p, x0, y, x1, y, 1, RAIL)
}

/* The mouth one goes in by, about the row `y`, open at its left end. */
export function mouth(p: Plate, x0: number, x1: number, y: number): void {
  drum(p, x0, x1, y, 17, 17, (x) => (x < x0 + 3 ? RAIL : x % 6 === 0 ? SEAM : FRAME[2]))
  for (let j = -14; j <= 14; j++) {
    const half = 4.5 * Math.sqrt(1 - (j / 15) ** 2)
    for (let i = -half; i <= half; i++) {
      p.put(x0 + 1 + i, y + j, EDGE, 0, 0, 1)
    }
  }
}

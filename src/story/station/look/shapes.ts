import { clamp, hash, type RGB } from '../../base/math'
import type { Plate } from './plate'

type Inks = readonly RGB[]
export interface Box { x0: number; y0: number; x1: number; y1: number }

/* What a place of a skin looks like, as a step in its inks; null where it is torn away. */
export type Skin = (x: number, y: number) => RGB | null

/* A round body lying along x: `r0` at its left end, `r1` at its right. */
export function drum(p: Plate, x0: number, x1: number, y: number, r0: number, r1: number, skin: Skin): void {
  for (let x = x0; x < x1; x++) {
    const t = (x - x0) / (x1 - x0)
    const r = r0 + (r1 - r0) * t
    const slope = (r0 - r1) / (x1 - x0)
    for (let j = -Math.floor(r); j < r; j++) {
      const c = skin(x, y + j)
      if (c !== null) {
        const v = clamp((j + 0.5) / r, -1, 1)
        p.put(x, y + j, c, slope, v, Math.sqrt(1 - v * v))
      }
    }
  }
}

export function ball(p: Plate, x: number, y: number, r: number, skin: Skin): void {
  const { left, top, w, h } = p.box
  const [j1, i1] = [Math.min(r, top + h - y), Math.min(r, left + w - x)]
  for (let j = Math.max(-Math.ceil(r), Math.floor(top - y)); j <= j1; j++) {
    for (let i = Math.max(-Math.ceil(r), Math.floor(left - x)); i <= i1; i++) {
      const d = (i * i + j * j) / (r * r)
      const c = d <= 1 ? skin(x + i, y + j) : null
      if (c !== null) {
        p.put(x + i, y + j, c, i / r, j / r, Math.sqrt(1 - d))
      }
    }
  }
}

/* A round bar from one place to another, `wide` cells through. */
export function bar(p: Plate, x0: number, y0: number, x1: number, y1: number, wide: number, c: RGB): void {
  const long = Math.max(1, Math.hypot(x1 - x0, y1 - y0))
  const ux = (x1 - x0) / long
  const uy = (y1 - y0) / long
  for (let k = 0; k <= long; k += 0.5) {
    for (let e = -(wide - 1) / 2; e <= (wide - 1) / 2; e += 0.5) {
      const v = wide > 1 ? (e / (wide / 2)) : 0
      p.put(x0 + ux * k - uy * e, y0 + uy * k + ux * e, c, -uy * v, ux * v, 0.6)
    }
  }
}

/* A cord that hangs in no weight: it lies in slow curls. */
export function cord(p: Plate, pts: readonly (readonly [number, number])[], c: RGB): void {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[Math.max(0, k - 1)]
    const [bx, by] = pts[k]
    const [cx, cy] = pts[k + 1]
    const [dx, dy] = pts[Math.min(pts.length - 1, k + 2)]
    for (let t = 0; t < 1; t += 0.02) {
      const f = (a: number, b: number, m: number, d: number): number => 0.5 * (2 * b + (m - a) * t + (2 * a - 5 * b + 4 * m - d) * t * t + (3 * b - a - 3 * m + d) * t * t * t)
      p.put(f(ax, bx, cx, dx), f(ay, by, cy, dy), c, 0, -0.5, 0.6)
    }
  }
}

/* A flat thing seen from the front. */
export function flat(p: Plate, { x0, y0, x1, y1 }: Box, skin: Skin, nx = 0, ny = 0): void {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const c = skin(x, y)
      if (c !== null) {
        const e = x === x0 ? -0.8 : x === x1 - 1 ? 0.8 : 0
        const f = y === y0 ? -0.9 : y === y1 - 1 ? 0.9 : 0
        p.put(x, y, c, nx + e, ny + f, 1)
      }
    }
  }
}

/* A step of the inks for a plate of a hull: each a little unlike the next. */
export const shadeOf = (inks: Inks, n: number, salt: number, from = 1): RGB => inks[clamp(from + Math.floor(hash(n, salt) * 2.4), 0, inks.length - 1)]

/* Soft lumps, 0 to 1, about `by` cells wide. */
export function lumps(x: number, y: number, by: number, salt: number): number {
  const u = x / by
  const v = y / by
  const i = Math.floor(u)
  const j = Math.floor(v)
  const a = u - i
  const b = v - j
  const q = (m: number, n: number): number => hash((i + m) * 73 + (j + n) * 1931, salt)
  const e = a * a * (3 - 2 * a)
  const f = b * b * (3 - 2 * b)
  return (q(0, 0) * (1 - e) + q(1, 0) * e) * (1 - f) + (q(0, 1) * (1 - e) + q(1, 1) * e) * f
}

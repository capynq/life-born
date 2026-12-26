import { clamp, type RGB } from '../../../base/math'
import type { Plate } from '../plate'
import { ball, bar, flat, type Box, type Skin } from '../shapes'

/* The yard is painted tile by tile: what does not reach into a tile costs next to nothing. */
export function touches({ box: { left, top, w, h } }: Plate, x0: number, y0: number, x1: number, y1: number, more = 0): boolean {
  return Math.max(x0, x1) + more >= left && Math.min(x0, x1) - more <= left + w && Math.max(y0, y1) + more >= top && Math.min(y0, y1) - more <= top + h
}

export function barIn(p: Plate, x0: number, y0: number, x1: number, y1: number, wide: number, c: RGB): void {
  if (touches(p, x0, y0, x1, y1, wide)) {
    bar(p, x0, y0, x1, y1, wide, c)
  }
}

export function ballIn(p: Plate, x: number, y: number, r: number, skin: Skin): void {
  if (touches(p, x, y, x, y, r + 1)) {
    ball(p, x, y, r, skin)
  }
}

export function flatIn(p: Plate, { x0, y0, x1, y1 }: Box, skin: Skin, nx = 0, ny = 0): void {
  if (touches(p, x0, y0, x1, y1)) {
    flat(p, { x0, y0, x1, y1 }, skin, nx, ny)
  }
}

/* Round bodies, along x and upright. */
export function drumIn(p: Plate, x0: number, x1: number, at: number, r0: number, r1: number, skin: Skin): void {
  const y = Math.floor(at)
  const { left, top, w, h } = p.box
  const slope = (r0 - r1) / (x1 - x0)
  for (let x = Math.max(Math.ceil(x0), left); x < Math.min(x1, left + w); x++) {
    const r = r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)
    for (let j = Math.max(-Math.floor(r), top - y); j < Math.min(r, top + h - y); j++) {
      const c = skin(x, y + j)
      if (c !== null) {
        const v = clamp((j + 0.5) / r, -1, 1)
        p.put(x, y + j, c, slope, v, Math.sqrt(1 - v * v))
      }
    }
  }
}

export function towerIn(p: Plate, at: number, y0: number, y1: number, r: number, skin: Skin): void {
  const x = Math.floor(at)
  const { left, top, w, h } = p.box
  for (let y = Math.max(Math.ceil(y0), top); y < Math.min(y1, top + h); y++) {
    for (let i = Math.max(-Math.floor(r), left - x); i < Math.min(r, left + w - x); i++) {
      const c = skin(x + i, y)
      if (c !== null) {
        const u = clamp((i + 0.5) / r, -1, 1)
        p.put(x + i, y, c, u, 0, Math.sqrt(1 - u * u))
      }
    }
  }
}

/* Two rails and the struts between them, in any direction. */
export interface Truss { x0: number; y0: number; x1: number; y1: number; wide: number; step: number; rail: number; inks: readonly [RGB, RGB] }

export function trussIn(p: Plate, { x0, y0, x1, y1, wide, step, rail, inks }: Truss): void {
  if (!touches(p, x0, y0, x1, y1, wide)) {
    return
  }
  const long = Math.hypot(x1 - x0, y1 - y0)
  const [ux, uy] = [(x1 - x0) / long, (y1 - y0) / long]
  const n = Math.max(1, Math.round(long / step))
  const thin = Math.max(1, rail - 2)
  const h = wide / 2
  const at = (k: number, e: number): [number, number] => [x0 + (ux * k * long) / n - uy * e, y0 + (uy * k * long) / n + ux * e]
  const from = (a: readonly [number, number], b: readonly [number, number], thick: number, c: RGB): void => barIn(p, a[0], a[1], b[0], b[1], thick, c)
  for (let k = 0; k < n; k++) {
    const side = k % 2 === 0 ? -h : h
    from(at(k, side), at(k + 1, -side), thin, inks[0])
    from(at(k, -h), at(k, h), thin, inks[0])
  }
  for (const e of [-h, h]) {
    from(at(0, e), at(n, e), rail, inks[1])
  }
}

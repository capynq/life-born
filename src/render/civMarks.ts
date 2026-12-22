import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { MAP_INK } from './civInk'

/* The civ layer's marks over the ground (LB-9 C4, LB-124): rings, probe diamonds, probe dots and the capital crown, each with a dithered alpha. Pure functions of their numbers and the framebuffer. */

export const RING = 5
export const DIAMOND = 7
export const DOT = 4
export const CROWN = 3
export const SHIP = 5

export function dithered(fb: Framebuffer, x: number, y: number, ink: number, alpha: number): void {
  const ix = Math.round(x)
  const iy = Math.round(y)
  if (ix < 0 || iy < 0 || ix >= fb.width || iy >= fb.height || alpha <= bayer(ix, iy)) {
    return
  }
  fb.pixels[iy * fb.width + ix] = ink
}

export function ring(fb: Framebuffer, cx: number, cy: number, r: number, ink: number, alpha: number): void {
  const x0 = Math.round(cx)
  const y0 = Math.round(cy)
  const radius = Math.max(1, Math.round(r))
  let x = radius
  let y = 0
  let err = 1 - radius
  while (x >= y) {
    dithered(fb, x0 + x, y0 + y, ink, alpha)
    dithered(fb, x0 - x, y0 + y, ink, alpha)
    dithered(fb, x0 + x, y0 - y, ink, alpha)
    dithered(fb, x0 - x, y0 - y, ink, alpha)
    dithered(fb, x0 + y, y0 + x, ink, alpha)
    dithered(fb, x0 - y, y0 + x, ink, alpha)
    dithered(fb, x0 + y, y0 - x, ink, alpha)
    dithered(fb, x0 - y, y0 - x, ink, alpha)
    y++
    if (err <= 0) {
      err += 2 * y + 1
    } else {
      x--
      err += 2 * (y - x) + 1
    }
  }
}

/* A rotated-square outline, |dx| + |dy| = r: corners at the four points of the compass, unlike a ring. With n makers on one light, maker k takes every n-th pixel. */
export function diamond(fb: Framebuffer, cx: number, cy: number, r: number, ink: number, alpha: number, k: number, n: number): void {
  const x0 = Math.round(cx)
  const y0 = Math.round(cy)
  let m = 0
  for (let t = 0; t < r; t++) {
    const pts = [r - t, t, -t, r - t, t - r, -t, t, t - r]
    for (let p = 0; p < 8; p += 2) {
      if (m % n === k) {
        dithered(fb, x0 + pts[p], y0 + pts[p + 1], ink, alpha)
      }
      m++
    }
  }
}

const CROWN_ROWS = ['y.y.y', 'yyyyy', 'yoyoy'] as const

/* The plate a crown stands on, in pixels, for a crown at (cx, cy). */
export function crownPlate(cx: number, cy: number): { x: number; y: number; w: number; h: number } {
  return { x: Math.round(cx) - 3, y: Math.round(cy) - 6, w: 7, h: 5 }
}

/* The capital's crown: a 5 x 3 gold glyph on a dark plate, its foot two pixels above the star, so it reads over a bright core. */
export function crown(fb: Framebuffer, cx: number, cy: number, alpha: number): void {
  const plate = crownPlate(cx, cy)
  const x0 = plate.x + 1
  const y0 = plate.y + 1
  for (let y = -1; y < plate.h - 1; y++) {
    for (let x = -1; x < plate.w - 1; x++) {
      dithered(fb, x0 + x, y0 + y, C.void, alpha)
    }
  }
  for (let y = 0; y < CROWN_ROWS.length; y++) {
    const row = CROWN_ROWS[y]
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]
      if (ch !== '.') {
        dithered(fb, x0 + x, y0 + y, ch === 'y' ? MAP_INK.crown : MAP_INK.crownDark, alpha)
      }
    }
  }
}

export interface CivMarks {
  /* x, y, r, ink, alpha */
  rings: number[]
  /* x, y, r, ink, alpha, k, n: maker k of n shares the outline's pixels */
  diamonds: number[]
  /* x, y, ink, alpha */
  dots: number[]
  /* x, y, alpha: the capital worlds at system zoom */
  crowns: number[]
  /* x, y, trail x, trail y, ink */
  ships: number[]
}

export function drawMarks(fb: Framebuffer, m: CivMarks): void {
  const { rings, diamonds, dots, crowns } = m
  for (let o = 0; o < diamonds.length; o += DIAMOND) {
    diamond(fb, diamonds[o], diamonds[o + 1], diamonds[o + 2], diamonds[o + 3], diamonds[o + 4], diamonds[o + 5], diamonds[o + 6])
  }
  for (let o = 0; o < rings.length; o += RING) {
    ring(fb, rings[o], rings[o + 1], rings[o + 2], rings[o + 3], rings[o + 4])
  }
  for (let o = 0; o < dots.length; o += DOT) {
    dithered(fb, dots[o], dots[o + 1], dots[o + 2], dots[o + 3])
  }
  for (let o = 0; o < crowns.length; o += CROWN) {
    crown(fb, crowns[o], crowns[o + 1], crowns[o + 2])
  }
}

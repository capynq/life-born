import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { MAP_INK } from './civInk'

/* The civ layer's marks over the regions (LB-9 C4, LB-124): star pips, rings, probe diamonds, ship dots, dotted and solid route lines and the capital crown, each with a dithered alpha. Pure functions of their numbers and the framebuffer. */

export const RING = 5
export const DIAMOND = 7
export const DOT = 4
export const LINE = 7
export const CROWN = 3
export const SHIP = 5
export const PIP = 5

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

/* A line every `every` pixels (1 is solid, 3 dotted). */
export function line(fb: Framebuffer, ax: number, ay: number, bx: number, by: number, ink: number, alpha: number, every: number): void {
  let x = Math.round(ax)
  let y = Math.round(ay)
  const x1 = Math.round(bx)
  const y1 = Math.round(by)
  const dx = Math.abs(x1 - x)
  const dy = -Math.abs(y1 - y)
  const sx = x < x1 ? 1 : -1
  const sy = y < y1 ? 1 : -1
  let err = dx + dy
  let step = 0
  while (step < 4096) {
    if (step % every === 0) {
      dithered(fb, x, y, ink, alpha)
    }
    if (x === x1 && y === y1) {
      return
    }
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
    step++
  }
}

const CROWN_ROWS = ['y.y.y', 'yyyyy', 'yoyoy'] as const

/* The capital's crown: a 5 x 3 gold glyph on a dark plate, its foot two pixels above the star, so it reads over a bright core. */
export function crown(fb: Framebuffer, cx: number, cy: number, alpha: number): void {
  const x0 = Math.round(cx) - 2
  const y0 = Math.round(cy) - 5
  for (let y = -1; y <= 3; y++) {
    for (let x = -1; x <= 5; x++) {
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

/* A ship: a white chevron pointing where it goes (its tip, and a pixel to each side a step behind) and a trail in its civ's ink back toward where it left. The trail takes the head's alpha, so at full alpha it is solid: a dithered trail that moves crawls as its pixels cross the Bayer cells. */
export function ship(fb: Framebuffer, x: number, y: number, tx: number, ty: number, ink: number, alpha: number): void {
  line(fb, tx, ty, x, y, ink, alpha, 1)
  const length = Math.hypot(x - tx, y - ty)
  if (length >= 1) {
    const ux = (x - tx) / length
    const uy = (y - ty) / length
    dithered(fb, x - 1.5 * ux - uy, y - 1.5 * uy + ux, MAP_INK.ship, alpha)
    dithered(fb, x - 1.5 * ux + uy, y - 1.5 * uy - ux, MAP_INK.ship, alpha)
  }
  dithered(fb, x, y, MAP_INK.ship, alpha)
}

/* A settled star's pip in its civ's ink inside a dark rim, so it reads over a bright core; its shape is its civ's texture (civHues PATTERNS): a square, a plus, a hollow square or an X, so two civs of one hue differ star by star. All rims go down before any pip, so close pips never hide each other's colour. */
const PIP_SHAPES: readonly (readonly number[])[] = [
  [-1, -1, 0, -1, 1, -1, -1, 0, 0, 0, 1, 0, -1, 1, 0, 1, 1, 1],
  [0, -2, 0, -1, -2, 0, -1, 0, 0, 0, 1, 0, 2, 0, 0, 1, 0, 2],
  [-1, -1, 0, -1, 1, -1, -1, 0, 1, 0, -1, 1, 0, 1, 1, 1],
  [-1, -1, 1, -1, 0, 0, -1, 1, 1, 1],
]

function pips(fb: Framebuffer, list: readonly number[]): void {
  for (let o = 0; o < list.length; o += PIP) {
    const x = Math.round(list[o])
    const y = Math.round(list[o + 1])
    const alpha = list[o + 3]
    for (let k = -1; k <= 1; k++) {
      dithered(fb, x + k, y - 2, C.void, alpha)
      dithered(fb, x + k, y + 2, C.void, alpha)
      dithered(fb, x - 2, y + k, C.void, alpha)
      dithered(fb, x + 2, y + k, C.void, alpha)
    }
    if (list[o + 4] === 2) {
      dithered(fb, x, y, C.void, alpha)
    }
  }
  for (let o = 0; o < list.length; o += PIP) {
    const x = Math.round(list[o])
    const y = Math.round(list[o + 1])
    const shape = PIP_SHAPES[list[o + 4]] ?? PIP_SHAPES[0]
    for (let k = 0; k < shape.length; k += 2) {
      dithered(fb, x + shape[k], y + shape[k + 1], list[o + 2], list[o + 3])
    }
  }
}

export interface CivMarks {
  /* x, y, ink, alpha, pattern: one per settled star in view */
  pips: number[]
  /* x, y, r, ink, alpha */
  rings: number[]
  /* x, y, r, ink, alpha, k, n: maker k of n shares the outline's pixels */
  diamonds: number[]
  /* x, y, ink, alpha */
  dots: number[]
  /* x0, y0, x1, y1, ink, alpha, every */
  lines: number[]
  /* x, y, alpha */
  crowns: number[]
  /* x, y, trail x, trail y, ink */
  ships: number[]
}

export function drawMarks(fb: Framebuffer, m: CivMarks, shipAlpha: number): void {
  const { rings, diamonds, dots, lines, crowns, ships } = m
  pips(fb, m.pips)
  for (let o = 0; o < lines.length; o += LINE) {
    line(fb, lines[o], lines[o + 1], lines[o + 2], lines[o + 3], lines[o + 4], lines[o + 5], lines[o + 6])
  }
  for (let o = 0; o < diamonds.length; o += DIAMOND) {
    diamond(fb, diamonds[o], diamonds[o + 1], diamonds[o + 2], diamonds[o + 3], diamonds[o + 4], diamonds[o + 5], diamonds[o + 6])
  }
  for (let o = 0; o < rings.length; o += RING) {
    ring(fb, rings[o], rings[o + 1], rings[o + 2], rings[o + 3], rings[o + 4])
  }
  for (let o = 0; o < dots.length; o += DOT) {
    dithered(fb, dots[o], dots[o + 1], dots[o + 2], dots[o + 3])
  }
  for (let o = 0; o < ships.length; o += SHIP) {
    ship(fb, ships[o], ships[o + 1], ships[o + 2], ships[o + 3], ships[o + 4], shipAlpha)
  }
  for (let o = 0; o < crowns.length; o += CROWN) {
    crown(fb, crowns[o], crowns[o + 1], crowns[o + 2])
  }
}

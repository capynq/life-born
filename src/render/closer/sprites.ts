import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { ROLE } from './palette'
import type { CloserFrame } from './frame'

/* Pixel primitives of the Closer view, in the mock's 3/4 top-down style (design 5.5): a footprint on the ground, a roof lifted by the height and a front wall below it. Every call writes roles into the picture's role buffer; x and y count from the core's top left corner, so they run from x0, y0 (0 or less) up to x1, y1 (past the last). */
export interface Pix {
  data: Uint8Array
  w: number
  h: number
  x0: number
  y0: number
  x1: number
  y1: number
}

export function makePix(f: CloserFrame): Pix {
  return { data: new Uint8Array(f.w * f.h), w: f.w, h: f.h, x0: 0 - f.ox, y0: 0 - f.oy, x1: f.w - f.ox, y1: f.h - f.oy }
}

export function inside(p: Pix, x: number, y: number): boolean {
  return x >= p.x0 && y >= p.y0 && x < p.x1 && y < p.y1
}

/* The place of a whole pixel in the buffer. */
export function pixAt(p: Pix, x: number, y: number): number {
  return (y - p.y0) * p.w + x - p.x0
}

export function dot(p: Pix, x: number, y: number, role: number): void {
  if (x >= p.x0 && y >= p.y0 && x < p.x1 && y < p.y1) {
    p.data[((y - p.y0) | 0) * p.w + ((x - p.x0) | 0)] = role
  }
}

export function rect(p: Pix, x: number, y: number, w: number, h: number, role: number): void {
  const { data } = p
  const x0 = Math.max(0, (x - p.x0) | 0)
  const y0 = Math.max(0, (y - p.y0) | 0)
  const x1 = Math.min(p.w, (x - p.x0 + w) | 0)
  const y1 = Math.min(p.h, (y - p.y0 + h) | 0)
  for (let j = y0; j < y1; j++) {
    const end = j * p.w + x1
    for (let o = j * p.w + x0; o < end; o++) {
      data[o] = role
    }
  }
}

export function dither(p: Pix, x: number, y: number, w: number, h: number, role: number, share: number): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      if (bayer(i, j) < share) {
        dot(p, i, j, role)
      }
    }
  }
}

export function vline(p: Pix, x: number, y0: number, y1: number, role: number): void {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
    dot(p, x, y, role)
  }
}

export function line(p: Pix, x0: number, y0: number, x1: number, y1: number, role: number, every = 1): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let k = 0; k <= n; k += every) {
    dot(p, Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), role)
  }
}

export interface Mat {
  roofL: number
  roof: number
  roofD: number
  wallL: number
  wall: number
  wallD: number
}

export const MAT = {
  timber: { roofL: ROLE.fieldA, roof: ROLE.timber, roofD: ROLE.timberD, wallL: ROLE.timber, wall: ROLE.timber, wallD: ROLE.timberD },
  thatch: { roofL: ROLE.fieldA, roof: ROLE.fieldA, roofD: ROLE.timber, wallL: ROLE.wall, wall: ROLE.timber, wallD: ROLE.timberD },
  house: { roofL: ROLE.roofL, roof: ROLE.roof, roofD: ROLE.roofD, wallL: ROLE.wallL, wall: ROLE.wall, wallD: ROLE.wallD },
  stone: { roofL: ROLE.stone, roof: ROLE.stone, roofD: ROLE.stoneD, wallL: ROLE.stone, wall: ROLE.stone, wallD: ROLE.stoneD },
  brick: { roofL: ROLE.brick, roof: ROLE.brickD, roofD: ROLE.rail, wallL: ROLE.brick, wall: ROLE.brick, wallD: ROLE.brickD },
  concrete: { roofL: ROLE.concrete, roof: ROLE.concrete, roofD: ROLE.concreteD, wallL: ROLE.concrete, wall: ROLE.concrete, wallD: ROLE.concreteD },
  glass: { roofL: ROLE.glassL, roof: ROLE.glass, roofD: ROLE.glassD, wallL: ROLE.glass, wall: ROLE.glass, wallD: ROLE.glassD },
  metal: { roofL: ROLE.metalL, roof: ROLE.metal, roofD: ROLE.metalD, wallL: ROLE.metalL, wall: ROLE.metal, wallD: ROLE.metalD },
  glow: { roofL: ROLE.glow, roof: ROLE.glow, roofD: ROLE.glowD, wallL: ROLE.metalL, wall: ROLE.metal, wallD: ROLE.metalD },
  wallRoof: { roofL: ROLE.wallL, roof: ROLE.wallL, roofD: ROLE.wall, wallL: ROLE.wallL, wall: ROLE.wall, wallD: ROLE.wallD },
  accent: { roofL: ROLE.accent, roof: ROLE.accent, roofD: ROLE.accentD, wallL: ROLE.wallL, wall: ROLE.wall, wallD: ROLE.wallD },
  ice: { roofL: ROLE.iceL, roof: ROLE.ice, roofD: ROLE.iceD, wallL: ROLE.iceL, wall: ROLE.ice, wallD: ROLE.iceD },
} as const satisfies Record<string, Mat>

/* Windows on a front wall: one per `sx` columns and `sy` rows; a keyed share is lit (the role shows dark glass by day and its era's light by night). */
export function windows(p: Pix, x: number, top: number, w: number, h: number, sx: number, sy: number, lit: number, share: number, seed: number): void {
  for (let j = top + 1; j < top + h - 1; j += sy) {
    for (let i = x + 1; i < x + w - 1; i += sx) {
      const on = hash32(seed, j * 97 + i) / 4294967296 < share
      dot(p, i, j, on ? lit : ROLE.winDark)
    }
  }
}

/* A block: footprint (x, y, w, d), lifted by h. Returns the wall's top row. */
export function box(p: Pix, x: number, y: number, w: number, d: number, h: number, m: Mat): number {
  const top = y - h
  rect(p, x, top, w, d, m.roof)
  rect(p, x, top, w, 1, m.roofL)
  const wall = top + d
  rect(p, x, wall, w, h, m.wall)
  vline(p, x + w - 1, wall, wall + h - 1, m.wallD)
  if (h > 0) {
    rect(p, x, wall, w - 1, 1, m.wallL)
  }
  return wall
}

/* A pitched roof over walls of height h: the ridge runs along the width, the near slope is darker. */
export function gable(p: Pix, x: number, y: number, w: number, d: number, h: number, m: Mat, steep = 1): number {
  const ridge = Math.max(1, Math.round((d / 2) * steep))
  const wallTop = y + d - h
  rect(p, x, wallTop, w, h, m.wall)
  vline(p, x + w - 1, wallTop, wallTop + h - 1, m.wallD)
  const roofTop = wallTop - ridge - 1
  rect(p, x, roofTop, w, ridge, m.roofL)
  rect(p, x, roofTop + ridge, w, Math.max(1, wallTop - roofTop - ridge), m.roof)
  dot(p, x, roofTop + ridge, m.roofD)
  dot(p, x + w - 1, roofTop + ridge, m.roofD)
  return wallTop
}

export function dome(p: Pix, cx: number, base: number, r: number, light: number, mid: number, dark: number): void {
  for (let j = -r; j <= 0; j++) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - j * j)) * 1.1)
    for (let i = -half; i <= half; i++) {
      const t = (i + half) / Math.max(1, 2 * half)
      dot(p, cx + i, base + j, j === -r || t < 0.3 ? light : t > 0.75 ? dark : mid)
    }
  }
}

/* A round tower of width w and height h, its top an ellipse. */
export function cylinder(p: Pix, x: number, base: number, w: number, h: number, light: number, mid: number, dark: number): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const t = i / Math.max(1, w - 1)
      dot(p, x + i, base - j, t < 0.3 ? light : t > 0.7 ? dark : mid)
    }
  }
  rect(p, x + 1, base - h, Math.max(1, w - 2), 1, light)
}

/* A needle: a shaft that thins to one pixel, with a lit tip. */
export function spire(p: Pix, cx: number, base: number, h: number, w: number, light: number, dark: number, tip: number): void {
  for (let j = 0; j < h; j++) {
    const half = Math.max(0, Math.round(((w - 1) / 2) * (1 - j / h)))
    for (let i = -half; i <= half; i++) {
      dot(p, cx + i, base - j, i <= 0 ? light : dark)
    }
  }
  dot(p, cx, base - h, tip)
}

/* Stepped terraces, each step a smaller block on the last; gardens on the ledges when asked. */
export function ziggurat(p: Pix, x: number, y: number, w: number, d: number, h: number, steps: number, m: Mat, ledge: number): void {
  const stepH = Math.max(1, Math.floor(h / steps))
  let lift = 0
  for (let s = 0; s < steps; s++) {
    const inset = s
    const bw = w - 2 * inset
    const bd = d - inset
    if (bw < 2 || bd < 2) {
      break
    }
    const sh = s === steps - 1 ? h - lift : stepH
    box(p, x + inset, y - lift, bw, bd, sh, m)
    lift += sh
    if (ledge >= 0 && s < steps - 1) {
      rect(p, x + inset, y - lift, bw, 1, ledge)
    }
  }
}

export function shadow(p: Pix, x: number, y: number, d: number, h: number): void {
  const len = Math.min(8, Math.max(1, Math.round(h / 3)))
  for (let j = 0; j < d; j++) {
    for (let i = 1; i <= len; i++) {
      const px = x - i
      const py = y + j + 1
      if (inside(p, px, py) && bayer(px, py) < 0.7) {
        const o = pixAt(p, px, py)
        if (p.data[o] <= ROLE.path && p.data[o] >= ROLE.sand) {
          p.data[o] = ROLE.shadow
        }
      }
    }
  }
}

import { BAYER4, bayer } from './dither'
import type { Framebuffer } from './framebuffer'

/* The civ layer's pixels (LB-9 C4, design 5 "Map"), drawn under the bodies. A pure function of the scene the page built (screen positions, inks, levels) and the framebuffer: tint discs per settled light, where each cell takes the highest cover any disc gives it (so one civ's overlapping lights read as one soft patch, never a sum) and the light that gave it owns the cell; a faint seam where two civs' tints meet; then rings, probe diamonds, dots and dotted lines, each with a dithered alpha. All work is bounded by the stamps' own boxes. */

export interface CivStamps {
  n: number
  x: Float32Array
  y: Float32Array
  civ: Int32Array
  ink: Uint8Array
  alt: Uint8Array
  edge: Uint8Array
  level: Float32Array
}

export interface CivScene {
  stamps: CivStamps
  radius: number
  borders: boolean
  /* x, y, r, ink, alpha */
  rings: number[]
  /* x, y, r, ink, alpha, k, n: maker k of n shares the outline's pixels */
  diamonds: number[]
  /* x, y, ink, alpha */
  dots: number[]
  /* x0, y0, x1, y1, ink, alpha */
  lines: number[]
}

export const RING = 5
export const DIAMOND = 7
export const DOT = 4
export const LINE = 6
const FALLOFF = 0.75
const MAX_GEN = 0xfffffff0
/* Ownership and cover are settled per CELL x CELL block (each pixel keeps its own dither threshold), which keeps the cost near the tinted area. */
const CELL = 2
const SEAM_PER_COVER = 2
const SEAM_MAX = 0.5

export function emptyStamps(): CivStamps {
  return { n: 0, x: new Float32Array(0), y: new Float32Array(0), civ: new Int32Array(0), ink: new Uint8Array(0), alt: new Uint8Array(0), edge: new Uint8Array(0), level: new Float32Array(0) }
}

export function growStamps(s: CivStamps, n: number): CivStamps {
  if (s.x.length >= n) {
    return s
  }
  const size = Math.max(n, s.x.length * 2, 64)
  return { n: s.n, x: new Float32Array(size), y: new Float32Array(size), civ: new Int32Array(size), ink: new Uint8Array(size), alt: new Uint8Array(size), edge: new Uint8Array(size), level: new Float32Array(size) }
}

function dithered(fb: Framebuffer, x: number, y: number, ink: number, alpha: number): void {
  const ix = Math.round(x)
  const iy = Math.round(y)
  if (ix < 0 || iy < 0 || ix >= fb.width || iy >= fb.height || alpha <= bayer(ix, iy)) {
    return
  }
  fb.pixels[iy * fb.width + ix] = ink
}

function ring(fb: Framebuffer, cx: number, cy: number, r: number, ink: number, alpha: number): void {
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

/* A rotated-square outline, |dx| + |dy| = r: corners at the four points of the compass, unlike a home ring. With n makers on one light, maker k takes every n-th pixel. */
function diamond(fb: Framebuffer, cx: number, cy: number, r: number, ink: number, alpha: number, k: number, n: number): void {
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

function dottedLine(fb: Framebuffer, ax: number, ay: number, bx: number, by: number, ink: number, alpha: number): void {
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
    if (step % 3 === 0) {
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

export class Territory {
  private owner = new Int32Array(0)
  private cover = new Float32Array(0)
  private gen = new Uint32Array(0)
  private touched = new Int32Array(0)
  private stamp = 0

  draw(fb: Framebuffer, scene: CivScene): void {
    this.tint(fb, scene)
    const { rings, diamonds, dots, lines } = scene
    for (let o = 0; o < lines.length; o += LINE) {
      dottedLine(fb, lines[o], lines[o + 1], lines[o + 2], lines[o + 3], lines[o + 4], lines[o + 5])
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
  }

  private ensure(size: number): void {
    if (this.gen.length !== size) {
      this.owner = new Int32Array(size)
      this.cover = new Float32Array(size)
      this.gen = new Uint32Array(size)
      this.touched = new Int32Array(size)
      this.stamp = 0
    }
    this.stamp++
    if (this.stamp >= MAX_GEN) {
      this.gen.fill(0)
      this.stamp = 1
    }
  }

  private tint(fb: Framebuffer, scene: CivScene): void {
    const s = scene.stamps
    if (s.n === 0) {
      return
    }
    const cw = Math.ceil(fb.width / CELL)
    const ch = Math.ceil(fb.height / CELL)
    this.ensure(cw * ch)
    const { owner, cover, gen, touched } = this
    const g = this.stamp
    const r = scene.radius
    const r2 = r * r
    let count = 0
    for (let k = 0; k < s.n; k++) {
      const level = s.level[k]
      if (level <= 0.01) {
        continue
      }
      const sx = s.x[k]
      const sy = s.y[k]
      const c0 = Math.max(0, Math.floor((sx - r) / CELL))
      const c1 = Math.min(cw - 1, Math.floor((sx + r) / CELL))
      const r0 = Math.max(0, Math.floor((sy - r) / CELL))
      const r1 = Math.min(ch - 1, Math.floor((sy + r) / CELL))
      for (let cy = r0; cy <= r1; cy++) {
        const dy = cy * CELL + CELL / 2 - sy
        for (let cx = c0; cx <= c1; cx++) {
          const dx = cx * CELL + CELL / 2 - sx
          const d2 = dx * dx + dy * dy
          if (d2 >= r2) {
            continue
          }
          const own = level * (1 - (FALLOFF * d2) / r2)
          const c = cy * cw + cx
          if (gen[c] !== g) {
            gen[c] = g
            touched[count++] = c
          } else if (own <= cover[c]) {
            continue
          }
          cover[c] = own
          owner[c] = k
        }
      }
    }
    for (let t = 0; t < count; t++) {
      this.paintCell(fb, scene, touched[t], cw, ch)
    }
  }

  /* One cell: a seam when the cell to its right or below belongs to another civ (both civs' edge inks in a checker, as faint as SEAM_PER_COVER times the cover there), else its pixels dithered by its cover. */
  private paintCell(fb: Framebuffer, scene: CivScene, c: number, cw: number, ch: number): void {
    const { owner, gen } = this
    const g = this.stamp
    const s = scene.stamps
    const k = owner[c]
    const civ = s.civ[k]
    const cx = c % cw
    const cy = (c - cx) / cw
    let other = -1
    if (scene.borders && civ >= 0) {
      const right = cx + 1 < cw && gen[c + 1] === g ? owner[c + 1] : -1
      const down = cy + 1 < ch && gen[c + cw] === g ? owner[c + cw] : -1
      other = right >= 0 && s.civ[right] >= 0 && s.civ[right] !== civ ? right : down >= 0 && s.civ[down] >= 0 && s.civ[down] !== civ ? down : -1
    }
    const w = fb.width
    const pixels = fb.pixels
    const x0 = cx * CELL
    const y0 = cy * CELL
    const x1 = Math.min(w, x0 + CELL)
    const y1 = Math.min(fb.height, y0 + CELL)
    const cover = this.cover[c]
    if (other >= 0) {
      const seam = Math.min(SEAM_MAX, SEAM_PER_COVER * cover)
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (seam > BAYER4[(y & 3) * 4 + (x & 3)]) {
            pixels[y * w + x] = ((x + y) & 1) === 0 ? s.edge[k] : s.edge[other]
          }
        }
      }
      return
    }
    const ink = s.ink[k]
    const alt = s.alt[k]
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (cover > BAYER4[(y & 3) * 4 + (x & 3)]) {
          pixels[y * w + x] = alt !== 0 && ((x + y) & 1) === 1 ? alt : ink
        }
      }
    }
  }
}

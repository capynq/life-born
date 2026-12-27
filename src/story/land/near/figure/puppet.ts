import { BAYER, blended } from '../../../base/math'
import { NEAREST } from '../near.constants'
import type { Box, Sheet } from '../nearScreen'
import { CREASE, SLANT, TONE } from './figure.constants'
import type { Stuff } from './stuff'

/* A place: right on the screen, up, and toward the viewer, in cells from between the boots. */
export interface Place {
  x: number
  u: number
  d: number
}

/* What is seen where a surface leans (x right, u up, d toward the viewer), `at` so high and so far along its limb, 0 to 1; null: the stuff it is made of. */
export type Mark = (x: number, u: number, d: number, at: number, along: number) => Stuff | null

const FAR = -1e6

/* A figure of balls and tapering limbs in the light, drawn point by point into a small sheet; what is nearer covers what is behind. */
export class Puppet implements Sheet {
  w = 0
  h = 0
  cells = new Uint32Array(0)
  /* Where anything is drawn: only there is it wiped, lined, cut and laid down. */
  readonly box: Box = { i0: 0, j0: 0, i1: 0, j1: 0 }
  private deep = new Float32Array(0)
  private fine = 1
  /* Between his boots, in points of the sheet. */
  private mx = 0
  private my = 0
  private sun: Place = { x: 0, u: 1, d: 0 }

  /* `wide` cells to each side, `high` up and `low` down. */
  begin(fine: number, wide: number, high: number, low: number, sun: Place): void {
    this.wipe()
    this.fine = fine
    this.w = wide * 2 * fine
    this.h = (high + low) * fine
    this.mx = wide * fine
    this.my = high * fine
    if (this.cells.length < this.w * this.h) {
      const all = wide * 2 * (high + low) * Math.max(fine, NEAREST.foot) ** 2
      this.cells = new Uint32Array(all)
      this.deep = new Float32Array(all).fill(FAR)
    }
    Object.assign(this.box, { i0: this.w, j0: this.h, i1: 0, j1: 0 })
    const long = Math.hypot(sun.x, sun.u, sun.d)
    this.sun = { x: sun.x / long, u: sun.u / long, d: sun.d / long }
  }

  private wipe(): void {
    const { w, box: { i0, j0, i1, j1 } } = this
    for (let j = j0; j < j1; j++) {
      this.cells.fill(0, j * w + i0, j * w + i1)
      this.deep.fill(FAR, j * w + i0, j * w + i1)
    }
  }

  /* The sheet's corner from between his boots, in points. */
  get left(): number {
    return -this.mx
  }

  get top(): number {
    return -this.my
  }

  ball(c: Place, r: number, flat: number, stuff: Stuff, mark?: Mark): void {
    this.limb(c, c, r, r, stuff, mark, flat)
  }

  /* From one place to another, so thick at each; `flat` is how high its round is to its width. */
  limb(a: Place, b: Place, ra: number, rb: number, stuff: Stuff, mark?: Mark, flat = 1): void {
    const { fine, w, h, mx, my, cells, deep, sun } = this
    const ax = a.x
    const ay = -a.u + a.d * SLANT
    const bx = b.x - ax
    const by = -b.u + b.d * SLANT - ay
    const az = a.d + a.u * SLANT
    const bz = b.d + b.u * SLANT - az
    const long = bx * bx + by * by
    const most = Math.max(ra, rb)
    const i0 = Math.max(0, Math.floor(mx + (Math.min(0, bx) + ax - most) * fine))
    const i1 = Math.min(w - 1, Math.ceil(mx + (Math.max(0, bx) + ax + most) * fine))
    const j0 = Math.max(0, Math.floor(my + (Math.min(0, by) + ay - most * flat) * fine))
    const j1 = Math.min(h - 1, Math.ceil(my + (Math.max(0, by) + ay + most * flat) * fine))
    this.widen(i0, j0, i1 + 1, j1 + 1)
    for (let j = j0; j <= j1; j++) {
      const y = (j + 0.5 - my) / fine - ay
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5 - mx) / fine - ax
        const s = long < 1e-6 ? 0 : (x * bx + y * by) / long
        const t = s < 0 ? 0 : s > 1 ? 1 : s
        const r = ra + (rb - ra) * t
        const nx = (x - bx * t) / r
        const nu = (by * t - y) / (r * flat)
        const rest = 1 - nx * nx - nu * nu
        if (rest <= 0) {
          continue
        }
        const nd = Math.sqrt(rest)
        const z = az + bz * t + nd * r
        const o = j * w + i
        if (z <= deep[o]) {
          continue
        }
        deep[o] = z
        const inks = mark?.(nx, nu, nd, a.u + (b.u - a.u) * t + nu * r * flat, s) ?? stuff
        const tone = Math.floor((nx * sun.x + nu * sun.u + nd * sun.d) * TONE.k + TONE.from + BAYER[((j & 3) << 2) | (i & 3)] * TONE.dither)
        cells[o] = inks[tone < 0 ? 0 : tone >= inks.length ? inks.length - 1 : tone]
      }
    }
  }

  private widen(i0: number, j0: number, i1: number, j1: number): void {
    const { box } = this
    if (i1 > i0 && j1 > j0) {
      box.i0 = Math.min(box.i0, i0)
      box.j0 = Math.min(box.j0, j0)
      box.i1 = Math.max(box.i1, i1)
      box.j1 = Math.max(box.j1, j1)
    }
  }

  /* Where one part stands before another the hinder one is darker; then a dark line round it all. */
  finish(edge: number): void {
    const { w, h, fine, cells, deep, box } = this
    const near = Math.max(1, Math.round(fine * CREASE.wide))
    for (let j = Math.max(near, box.j0); j < Math.min(h - near, box.j1); j++) {
      for (let i = Math.max(near, box.i0); i < Math.min(w - near, box.i1); i++) {
        const o = j * w + i
        const z = deep[o] + CREASE.deep
        if (z > FAR / 2 && (deep[o - near] > z || deep[o + near] > z || deep[o - near * w] > z || deep[o + near * w] > z)) {
          const c = cells[o]
          cells[o] = (0xff000000 | ((((c & 0xff00ff) * CREASE.keeps) >>> 8) & 0xff00ff) | ((((c & 0xff00) * CREASE.keeps) >>> 8) & 0xff00)) >>> 0
        }
      }
    }
    const wide = Math.max(1, Math.round(fine * CREASE.edge))
    const round = Math.max(1, Math.round(wide * 0.7))
    const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < w && j < h && deep[j * w + i] > FAR
    this.widen(Math.max(0, box.i0 - wide), Math.max(0, box.j0 - wide), Math.min(w, box.i1 + wide), Math.min(h, box.j1 + wide))
    for (let j = box.j0; j < box.j1; j++) {
      for (let i = box.i0; i < box.i1; i++) {
        const o = j * w + i
        if (cells[o] === 0 && (on(i - wide, j) || on(i + wide, j) || on(i, j - wide) || on(i, j + wide) || on(i - round, j - round) || on(i + round, j - round) || on(i - round, j + round) || on(i + round, j + round))) {
          cells[o] = edge
        }
      }
    }
  }

  /* All of it turns to an ink by a share. */
  light(ink: number, share: number): void {
    const { w, cells, box } = this
    for (let j = box.j0; j < box.j1; j++) {
      for (let o = j * w + box.i0; o < j * w + box.i1; o++) {
        if (cells[o] !== 0) {
          cells[o] = blended(cells[o], ink, Math.round(share * 256))
        }
      }
    }
  }

  /* Takes away what `lost` says, asked for each point: the place in cells from between his boots. */
  cut(lost: (x: number, y: number, i: number, j: number) => boolean): void {
    const { w, mx, my, fine, cells, box } = this
    for (let j = box.j0; j < box.j1; j++) {
      for (let i = box.i0; i < box.i1; i++) {
        if (cells[j * w + i] !== 0 && lost((i + 0.5 - mx) / fine, (j + 0.5 - my) / fine, i, j)) {
          cells[j * w + i] = 0
        }
      }
    }
  }
}

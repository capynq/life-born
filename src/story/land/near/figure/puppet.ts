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

/* A corner of a piece of cloth: where it is, how light it lies there, 0 to 1 over the inks, and how far across and down its piece. */
export interface Corner extends Place {
  light: number
  s: number
  t: number
}

const FAR = -1e6

const held = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)

/* From where and to where along a row a share that begins at `v` and grows by `d` is not under nothing. */
const starts = (v: number, d: number): number => (d > 0 ? -v / d - 1e-4 : v < -1e-6 && d === 0 ? Infinity : -Infinity)
const ends = (v: number, d: number): number => (d < 0 ? -v / d + 1e-4 : Infinity)

/* A figure of balls and tapering limbs in the light, drawn point by point into a small sheet; what is nearer covers what is behind. */
export class Puppet implements Sheet {
  w = 0
  h = 0
  cells = new Uint32Array(0)
  /* Where anything is drawn: only there is it wiped, lined, cut and laid down. */
  readonly box: Box = { i0: 0, j0: 0, i1: 0, j1: 0 }
  private deep = new Float32Array(0)
  /* Of each row, from where to where anything is drawn. */
  private lo = new Int32Array(0)
  private hi = new Int32Array(0)
  fine = 1
  /* Between his boots, in points of the sheet. */
  private mx = 0
  private my = 0
  sun: Readonly<Place> = { x: 0, u: 1, d: 0 }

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
    if (this.lo.length < this.h) {
      this.lo = new Int32Array(this.h).fill(1e6)
      this.hi = new Int32Array(this.h)
    }
    Object.assign(this.box, { i0: this.w, j0: this.h, i1: 0, j1: 0 })
    const long = Math.hypot(sun.x, sun.u, sun.d)
    this.sun = { x: sun.x / long, u: sun.u / long, d: sun.d / long }
  }

  private wipe(): void {
    const { w, lo, hi, box: { j0, j1 } } = this
    for (let j = j0; j < j1; j++) {
      if (hi[j] > lo[j]) {
        this.cells.fill(0, j * w + lo[j], j * w + hi[j])
        this.deep.fill(FAR, j * w + lo[j], j * w + hi[j])
      }
      lo[j] = 1e6
      hi[j] = 0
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
    const { fine, w, h, mx, my, cells, deep, lo, hi, sun } = this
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
      /* Only so far along the row as any of it can reach there. */
      const [t0, t1] = Math.abs(by) < 1e-6 ? [0, 1] : [held((y - Math.sign(by) * most * flat) / by), held((y + Math.sign(by) * most * flat) / by)]
      const round = long < 1e-6 ? most * Math.sqrt(Math.max(0, 1 - (y / (most * flat)) ** 2)) : most
      const from = Math.max(i0, Math.floor((Math.min(bx * t0, bx * t1) + ax - round) * fine + mx) - 1)
      const to = Math.min(i1, Math.ceil((Math.max(bx * t0, bx * t1) + ax + round) * fine + mx) + 1)
      lo[j] = Math.min(lo[j], from)
      hi[j] = Math.max(hi[j], to + 1)
      for (let i = from; i <= to; i++) {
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

  /* A piece of cloth between three corners, seen from both sides; `seam` says where it is of another stuff, by how far across and down. */
  cloth(a: Corner, b: Corner, c: Corner, stuff: Stuff, seam: ((s: number, t: number) => Stuff | null) | null): void {
    const { fine, w, h, mx, my, cells, deep, lo, hi } = this
    const [ax, bx, cx] = [mx + a.x * fine, mx + b.x * fine, mx + c.x * fine]
    const [ay, by, cy] = [my + (a.d * SLANT - a.u) * fine, my + (b.d * SLANT - b.u) * fine, my + (c.d * SLANT - c.u) * fine]
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 0.2) {
      return
    }
    const [i0, i1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))]
    const [j0, j1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5))]
    const cz = c.d + c.u * SLANT
    const [az, bz] = [a.d + a.u * SLANT - cz, b.d + b.u * SLANT - cz]
    /* The shares of the first two corners, as they change from point to point along a row. */
    const [dp, dq] = [(by - cy) / area, (cy - ay) / area]
    const [as, bs, at, bt, al, bl] = [a.s - c.s, b.s - c.s, a.t - c.t, b.t - c.t, a.light - c.light, b.light - c.light]
    this.widen(i0, j0, i1 + 1, j1 + 1)
    for (let j = j0; j <= j1; j++) {
      const y = j + 0.5
      const p0 = (bx * (cy - y) - cx * (by - y)) / area
      const q0 = (cx * (ay - y) - ax * (cy - y)) / area
      const from = Math.max(i0, Math.ceil(Math.max(starts(p0, dp), starts(q0, dq), starts(1 - p0 - q0, -dp - dq)) - 0.5))
      const to = Math.min(i1, Math.floor(Math.min(ends(p0, dp), ends(q0, dq), ends(1 - p0 - q0, -dp - dq)) - 0.5))
      if (to < from) {
        continue
      }
      lo[j] = Math.min(lo[j], from)
      hi[j] = Math.max(hi[j], to + 1)
      for (let i = from; i <= to; i++) {
        const p = p0 + dp * (i + 0.5)
        const q = q0 + dq * (i + 0.5)
        const z = az * p + bz * q + cz
        const o = j * w + i
        if (z <= deep[o]) {
          continue
        }
        deep[o] = z
        const of = seam === null ? stuff : (seam(as * p + bs * q + c.s, at * p + bt * q + c.t) ?? stuff)
        const tone = Math.floor((al * p + bl * q + c.light) * of.length + (BAYER[((j & 3) << 2) | (i & 3)] - 0.5) * 0.9)
        cells[o] = of[tone < 0 ? 0 : tone >= of.length ? of.length - 1 : tone]
      }
    }
  }

  /* Another figure of as many points a cell laid into this one, its boots at a place of this. */
  stamp(q: Puppet, at: Place): void {
    const { fine, w, h, cells, deep, lo, hi } = this
    const di = this.mx - q.mx + Math.round(at.x * fine)
    const dj = this.my - q.my + Math.round((at.d * SLANT - at.u) * fine)
    const dz = at.d + at.u * SLANT
    const [j0, j1] = [Math.max(q.box.j0, -dj), Math.min(q.box.j1, h - dj)]
    this.widen(Math.max(0, q.box.i0 + di), j0 + dj, Math.min(w, q.box.i1 + di), j1 + dj)
    for (let j = j0; j < j1; j++) {
      const [from, to] = [Math.max(q.lo[j], -di), Math.min(q.hi[j], w - di)]
      if (to <= from) {
        continue
      }
      const row = (j + dj) * w + di
      lo[j + dj] = Math.min(lo[j + dj], from + di)
      hi[j + dj] = Math.max(hi[j + dj], to + di)
      for (let i = from; i < to; i++) {
        const z = q.deep[j * q.w + i]
        if (z > FAR && z + dz > deep[row + i]) {
          deep[row + i] = z + dz
          cells[row + i] = q.cells[j * q.w + i]
        }
      }
    }
  }

  /* How light a place is that leans so. */
  lit(x: number, u: number, d: number): number {
    const { sun } = this
    return (x * sun.x + u * sun.u + d * sun.d) / (Math.hypot(x, u, d) || 1)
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
    const { w, h, fine, cells, deep, lo, hi, box } = this
    const near = Math.max(1, Math.round(fine * CREASE.wide))
    for (let j = Math.max(near, box.j0); j < Math.min(h - near, box.j1); j++) {
      for (let i = Math.max(near, lo[j]); i < Math.min(w - near, hi[j]); i++) {
        const o = j * w + i
        const z = deep[o] + CREASE.deep
        if (z > FAR / 2 && (deep[o - near] > z || deep[o + near] > z || deep[o - near * w] > z || deep[o + near * w] > z)) {
          const c = cells[o]
          cells[o] = (0xff000000 | ((((c & 0xff00ff) * CREASE.keeps) >>> 8) & 0xff00ff) | ((((c & 0xff00) * CREASE.keeps) >>> 8) & 0xff00)) >>> 0
        }
      }
    }
    this.line(edge, Math.max(1, Math.round(fine * CREASE.edge)))
  }

  /* An empty point is of the line where one so `wide` beside it is drawn. Each row is looked at only so far as it and those about it reach. */
  private line(edge: number, wide: number): void {
    const { w, h, cells, deep, box } = this
    const round = Math.max(1, Math.round(wide * 0.7))
    const [lo, hi] = [this.lo.slice(0, h), this.hi.slice(0, h)]
    const [j0, j1] = [Math.max(0, box.j0 - wide), Math.min(h, box.j1 + wide)]
    this.widen(Math.max(0, box.i0 - wide), j0, Math.min(w, box.i1 + wide), j1)
    const on = (i: number, o: number): boolean => i >= 0 && i < w && o >= 0 && o < w * h && deep[o] > FAR
    const [down, side] = [wide * w, round * w]
    for (let j = j0; j < j1; j++) {
      let [from, to] = [1e6, 0]
      for (let n = Math.max(0, j - wide); n <= Math.min(h - 1, j + wide); n++) {
        from = Math.min(from, lo[n])
        to = Math.max(to, hi[n])
      }
      from = this.lo[j] = Math.max(0, from - wide)
      to = this.hi[j] = Math.min(w, to + wide)
      for (let i = from; i < to; i++) {
        const o = j * w + i
        if (cells[o] === 0 && (on(i, o - down) || on(i, o + down) || on(i - wide, o - wide) || on(i + wide, o + wide) || on(i - round, o - round - side) || on(i + round, o + round - side) || on(i - round, o - round + side) || on(i + round, o + round + side))) {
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
    const { w, mx, my, fine, cells, lo, hi, box } = this
    for (let j = box.j0; j < box.j1; j++) {
      for (let i = lo[j]; i < hi[j]; i++) {
        if (cells[j * w + i] !== 0 && lost((i + 0.5 - mx) / fine, (j + 0.5 - my) / fine, i, j)) {
          cells[j * w + i] = 0
        }
      }
    }
  }
}

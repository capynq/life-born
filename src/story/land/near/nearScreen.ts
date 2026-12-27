import { BAYER, blended, packed, type RGB } from '../../base/math'
import { OVAL_RIM, Screen, type Much } from '../../base/screen'
import { Layer } from './layer'

const STEPS = 64
/* A light as it falls from its middle to its rim, by the square of the way. */
const FALL = Float32Array.from({ length: STEPS + 1 }, (_, k) => (1 - Math.sqrt(k / STEPS)) ** 2)
/* What a step of a light leaves of the dark, channel by channel. */
const KEEP = new Int32Array(96)
const BRIGHTEST = Math.max(...BAYER)

export interface Box {
  i0: number
  j0: number
  i1: number
  j1: number
}

/* Points of a drawing, row by row: 0 where there is nothing, else an ink with how much it covers. */
export interface Sheet {
  w: number
  h: number
  cells: Uint32Array
  /* Where anything of it is, if not all over. */
  readonly box?: Box
}

/* A sheet seen from near: one paints on it in cells as on any other, and each cell is `fine` points wide. Cells grow to blocks; lights, lines and rounds are as fine as the sheet. */
export class NearScreen extends Screen {
  override fine = 1
  /* How large a cell comes out in the picture, `fine` but for what is between two whole numbers. */
  close = 1
  /* Until when what is only seen later may be made in this frame. */
  until = 0
  /* The buffer's own size. */
  wide = 0
  high = 0
  private dx = 0
  private dy = 0
  private room = new ArrayBuffer(0)
  /* Where what is drawn in whole cells is gathered, while it is to be rounded off. */
  private readonly layer = new Layer()
  private soft = false

  /* `w` by `h` cells of `fine` points; a buffer once made is kept for all smaller ones. */
  open(w: number, h: number, fine: number): void {
    if (w === this.w && h === this.h && fine === this.fine) {
      return
    }
    this.w = w
    this.h = h
    this.fine = fine
    this.wide = w * fine
    this.high = h * fine
    this.layer.size(w, h)
    const all = this.wide * this.high
    if (this.room.byteLength < all * 4) {
      this.room = new ArrayBuffer(Math.ceil(all * 1.25) * 4)
    }
    this.px = new Uint8ClampedArray(this.room, 0, all * 4)
    this.px32 = new Uint32Array(this.room, 0, all)
  }

  /* All `paint` puts down in whole cells loses its stairs. */
  override smoothly(paint: () => void): void {
    const { soft } = this
    this.flush()
    this.soft = this.fine > 1
    paint()
    this.flush()
    this.soft = soft
  }

  private flush(): void {
    if (this.soft && !this.layer.isEmpty) {
      this.layer.lay(this.fine, this.dx, this.dy, (i, j, w, h, c, a) => this.block(i, j, w, h, c, a))
    }
  }

  override carry(x: number, y: number, paint: () => void): void {
    this.flush()
    const { dx, dy, fine } = this
    this.dx = Math.round((x - Math.round(x)) * fine)
    this.dy = Math.round((y - Math.round(y)) * fine)
    paint()
    this.flush()
    this.dx = dx
    this.dy = dy
  }

  /* The buffer's point of a place in cells, for what is drawn finer than cells. */
  across(x: number): number {
    return x * this.fine + this.dx
  }

  down(y: number): number {
    return y * this.fine + this.dy
  }

  override set(x: number, y: number, r: number, g: number, b: number, a = 1): void {
    const { fine } = this
    if (this.soft) {
      this.layer.put(Math.floor(x), Math.floor(y), r, g, b, a)
      return
    }
    this.block(Math.floor(x) * fine + this.dx, Math.floor(y) * fine + this.dy, fine, fine, packed(r & 255, g & 255, b & 255), a)
  }

  override add(x: number, y: number, r: number, g: number, b: number, a: number): void {
    const { fine } = this
    this.flush()
    this.shine(Math.floor(x) * fine + this.dx, Math.floor(y) * fine + this.dy, fine, fine, [r, g, b], a)
  }

  override spread(x0: number, y0: number, x1: number, y1: number, a: number, ink: (x: number, y: number, grain: number) => RGB | null): void {
    this.flush()
    const { fine, dx, dy, wide, high, px32 } = this
    const share = Math.round(256 * Math.min(1, a))
    const i1 = Math.min(wide - dx, (Math.floor(x1) + 1) * fine)
    const j1 = Math.min(high - dy, (Math.floor(y1) + 1) * fine)
    for (let j = Math.max(-dy, Math.floor(y0) * fine); j < j1; j++) {
      const y = (j + 0.5) / fine - 0.5
      for (let i = Math.max(-dx, Math.floor(x0) * fine); i < i1; i++) {
        const c = ink((i + 0.5) / fine - 0.5, y, BAYER[((j & 3) << 2) | (i & 3)])
        if (c !== null) {
          const o = (j + dy) * wide + i + dx
          px32[o] = blended(px32[o], packed(c[0], c[1], c[2]), share)
        }
      }
    }
  }

  override oval(cx: number, cy: number, rx: number, ry: number, core: number, c: RGB, a: number): void {
    this.flush()
    const { fine, wide, high, px32 } = this
    const ink = packed(c[0], c[1], c[2])
    const share = Math.round(256 * Math.min(1, a))
    const [X, Y] = [this.across(cx + 0.5) - 0.5, this.down(cy + 0.5) - 0.5]
    const [RX, RY] = [rx * fine, ry * fine]
    for (let j = Math.max(0, Math.ceil(Y - RY)); j <= Math.min(high - 1, Math.floor(Y + RY)); j++) {
      const dy = ((j - Y) / RY) ** 2
      const half = RX * Math.sqrt(Math.max(0, 1 - dy))
      const row = (j & 3) << 2
      const to = Math.min(wide - 1, Math.floor(X + half))
      for (let i = Math.max(0, Math.ceil(X - half)); i <= to; i++) {
        const d = ((i - X) / RX) ** 2 + dy
        if (d < core || (1 - d) * OVAL_RIM > BAYER[row | (i & 3)]) {
          px32[j * wide + i] = blended(px32[j * wide + i], ink, share)
        }
      }
    }
  }

  override veil(x0: number, y0: number, x1: number, y1: number, c: RGB, much: Much): void {
    const ink = packed(c[0], c[1], c[2])
    this.points(x0, y0, x1, y1, much, (o, a) => {
      this.px32[o] = blended(this.px32[o], ink, Math.round(256 * Math.min(1, a)))
    })
  }

  override shed(x0: number, y0: number, x1: number, y1: number, c: RGB, much: Much): void {
    const [r, g, b] = [(c[0] / 255) * 256, (c[1] / 255) * 256, (c[2] / 255) * 256]
    this.points(x0, y0, x1, y1, much, (o, a) => {
      this.px32[o] = kept(this.px32[o], Math.round(256 - r * a), Math.round(256 - g * a), Math.round(256 - b * a))
    })
  }

  private points(x0: number, y0: number, x1: number, y1: number, much: Much, put: (o: number, a: number) => void): void {
    this.flush()
    const { fine, dx, dy, wide, high } = this
    const i1 = Math.min(wide - dx, (Math.floor(x1) + 1) * fine)
    const j1 = Math.min(high - dy, (Math.floor(y1) + 1) * fine)
    for (let j = Math.max(-dy, Math.floor(y0) * fine); j < j1; j++) {
      const y = (j + 0.5) / fine - 0.5
      for (let i = Math.max(-dx, Math.floor(x0) * fine); i < i1; i++) {
        const a = much((i + 0.5) / fine - 0.5, y, BAYER[((j & 3) << 2) | (i & 3)])
        if (a > 0) {
          put((j + dy) * wide + i + dx, a)
        }
      }
    }
  }

  /* A drawing laid down point by point, its corner (left, top) points from the place (x, y). */
  blit(x: number, y: number, left: number, top: number, { w, h, cells, box }: Sheet, share = 1): void {
    this.flush()
    const { fine, wide, high, px32 } = this
    const i0 = x * fine + this.dx + left
    const j0 = y * fine + this.dy + top
    const to = Math.min(box?.i1 ?? w, wide - i0)
    const end = Math.min(box?.j1 ?? h, high - j0)
    for (let j = Math.max(box?.j0 ?? 0, -j0); j < end; j++) {
      for (let i = Math.max(box?.i0 ?? 0, -i0); i < to; i++) {
        const c = cells[j * w + i]
        if (c >= 0xff000000 && share >= 1) {
          px32[(j0 + j) * wide + i0 + i] = c
        } else if (c !== 0) {
          const o = (j0 + j) * wide + i0 + i
          px32[o] = blended(px32[o], c, Math.round((c >>> 24) * share))
        }
      }
    }
  }

  /* A sheet made for `from` points a cell, laid down in as many as there are now. Its corner is in its own points, from the point `ax`, `ay` of that cell. */
  stretch(x: number, y: number, [ax, ay]: readonly [number, number], [left, top]: readonly [number, number], { w, h, cells, box }: Sheet, from: number, share = 1): void {
    this.flush()
    const { fine, wide, high, px32 } = this
    const [i0, j0, k] = [x * fine + this.dx + ax, y * fine + this.dy + ay, from / fine]
    const to = Math.min(wide, i0 + Math.ceil(((box?.i1 ?? w) + left) / k))
    const end = Math.min(high, j0 + Math.ceil(((box?.j1 ?? h) + top) / k))
    for (let j = Math.max(0, j0 + Math.floor(((box?.j0 ?? 0) + top) / k)); j < end; j++) {
      const v = Math.floor((j - j0 + 0.5) * k) - top
      for (let i = Math.max(0, i0 + Math.floor(((box?.i0 ?? 0) + left) / k)); i < to; i++) {
        const u = Math.floor((i - i0 + 0.5) * k) - left
        const c = u < 0 || v < 0 || u >= w || v >= h ? 0 : cells[v * w + u]
        if (c !== 0) {
          px32[j * wide + i] = blended(px32[j * wide + i], c, Math.round((c >>> 24) * Math.min(1, share)))
        }
      }
    }
  }

  /* `ink` on so many points, clipped at the rim. */
  block(i: number, j: number, w: number, h: number, ink: number, a: number): void {
    const { wide, px32 } = this
    const i0 = i < 0 ? 0 : i
    const i1 = Math.min(wide, i + w)
    const j1 = Math.min(this.high, j + h)
    const share = Math.round(256 * Math.min(1, a))
    for (let y = j < 0 ? 0 : j; y < j1; y++) {
      for (let o = y * wide + i0; o < y * wide + i1; o++) {
        px32[o] = share >= 256 ? ink : blended(px32[o], ink, share)
      }
    }
  }

  private shine(i: number, j: number, w: number, h: number, c: RGB, a: number): void {
    const { wide, px32 } = this
    const i0 = i < 0 ? 0 : i
    const i1 = Math.min(wide, i + w)
    const j1 = Math.min(this.high, j + h)
    const keepR = Math.round(256 - (c[0] / 255) * a * 256)
    const keepG = Math.round(256 - (c[1] / 255) * a * 256)
    const keepB = Math.round(256 - (c[2] / 255) * a * 256)
    for (let y = j < 0 ? 0 : j; y < j1; y++) {
      for (let o = y * wide + i0; o < y * wide + i1; o++) {
        px32[o] = kept(px32[o], keepR, keepG, keepB)
      }
    }
  }

  /* `flat`: how high it is to its width. */
  override glow(x: number, y: number, r: number, c: RGB, strength: number, steps = 6, flat = 1): void {
    const { fine, wide, high, px32 } = this
    if (strength <= 0.01 || r < 1 || x < -r || y < -r || x > this.w + r || y > this.h + r) {
      return
    }
    this.flush()
    const far = r * fine
    const cx = this.across(x)
    const cy = this.down(y)
    for (let q = 0; q < (steps + 2) * 3; q++) {
      KEEP[q] = Math.round(256 * (1 - (c[q % 3] / 255) * Math.min(1, (Math.floor(q / 3) / steps) * strength)))
    }
    const scale = STEPS / (far * far)
    /* Further out not even the brightest dither lights a point. */
    const ends = far * (1 - Math.sqrt((1 - BRIGHTEST) / steps))
    for (let j = Math.max(0, Math.ceil(cy - ends * flat)); j <= Math.min(high - 1, Math.floor(cy + ends * flat)); j++) {
      const dy = ((j - cy) / flat) ** 2
      const half = Math.sqrt(Math.max(0, ends * ends - dy))
      const row = (j & 3) << 2
      const to = Math.min(wide - 1, Math.floor(cx + half))
      for (let i = Math.max(0, Math.ceil(cx - half)); i <= to; i++) {
        const q = (FALL[(((i - cx) * (i - cx) + dy) * scale) | 0] * steps + BAYER[row | (i & 3)]) | 0
        if (q > 0) {
          const o = q * 3
          px32[j * wide + i] = kept(px32[j * wide + i], KEEP[o], KEEP[o + 1], KEEP[o + 2])
        }
      }
    }
  }

  override beam(x0: number, y0: number, x1: number, y1: number, c: RGB, a: number): void {
    this.line(x0, y0, x1, y1, (i, j, w, h) => this.shine(i, j, w, h, c, a))
  }

  override stroke(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 1): void {
    const ink = packed(c[0], c[1], c[2])
    this.line(x0, y0, x1, y1, (i, j, w, h) => this.block(i, j, w, h, ink, a))
  }

  /* A line one cell thick, each point of it once. */
  private line(x0: number, y0: number, x1: number, y1: number, each: (i: number, j: number, w: number, h: number) => void): void {
    const { fine } = this
    this.flush()
    const [ax, ay, bx, by] = [Math.floor(this.across(x0)), Math.floor(this.down(y0)), Math.floor(this.across(x1)), Math.floor(this.down(y1))]
    const flat = Math.abs(bx - ax) >= Math.abs(by - ay)
    const n = Math.min(4096, Math.max(Math.abs(bx - ax), Math.abs(by - ay)))
    const [sx, sy] = [Math.sign(bx - ax), Math.sign(by - ay)]
    for (let k = 0; k < n + fine; k++) {
      const f = n === 0 ? 0 : Math.min(1, k / n)
      if (flat) {
        each(ax + (sx || 1) * k + (sx < 0 ? fine - 1 : 0), Math.round(ay + (by - ay) * f), 1, fine)
      } else {
        each(Math.round(ax + (bx - ax) * f), ay + sy * k + (sy < 0 ? fine - 1 : 0), fine, 1)
      }
    }
  }

  override disc(x: number, y: number, r: number, c: RGB, a = 1): void {
    const { fine } = this
    this.flush()
    const far = (r + 0.4) * fine
    const ink = packed(c[0], c[1], c[2])
    const cx = Math.round(this.across(Math.round(x) + 0.5))
    const cy = Math.round(this.down(Math.round(y) + 0.5))
    for (let j = Math.ceil(-far); j < far; j++) {
      const half = Math.round(Math.sqrt(Math.max(0, far * far - (j + 0.5) ** 2)))
      this.block(cx - half, cy + j, half * 2, 1, ink, a)
    }
  }
}

/* A point lit so that of its dark, channel by channel, this much of 256 is left. */
export const kept = (c: number, r: number, g: number, b: number): number =>
  (0xff000000 | ((255 - (((255 - ((c >>> 16) & 255)) * b) >> 8)) << 16) | ((255 - (((255 - ((c >>> 8) & 255)) * g) >> 8)) << 8) | (255 - (((255 - (c & 255)) * r) >> 8))) >>> 0

import { clamp, lighter, packed } from '../base/math'
import type { Screen } from '../base/screen'
import { Bloom } from '../../render/bloom'
import { Framebuffer } from '../../render/framebuffer'
import { C, PALETTE_ABGR } from '../../render/palette'
import { FIRE } from './start.constants'

/* How bright each colour is, 0 to 1. */
const BRIGHT = Float32Array.from(PALETTE_ABGR, (c) => ((c & 0xff) * 0.5 + ((c >> 8) & 0xff) * 0.38 + ((c >> 16) & 0xff) * 0.12) / 255)
const OPAQUE = 0xff000000
const ENDS = 0xff00ff
const GREEN = 0xff00

/* The burst's fire in cells two of the picture's wide. It is painted in one frame of the page and gets its light in the next; what is ready is laid over every frame's picture. */
export class Fire {
  readonly fb = new Framebuffer(8, 8)
  private readonly bloom = new Bloom(2)
  private readonly inks = PALETTE_ABGR.slice()
  /* Each cell with its light, and its light alone where there is no fire. */
  private cells = new Uint32Array(0)
  private shines = new Uint32Array(0)
  private row = new Uint32Array(0)
  private painted = false

  /* `paint` puts the fire of this moment on an empty sheet; `shown`: how much is left while it goes. */
  step(s: Screen, shown: number, paint: (fb: Framebuffer) => void): void {
    const { fb } = this
    const w = Math.ceil(s.w / FIRE.cell)
    const h = Math.ceil(s.h / FIRE.cell)
    const first = fb.width !== w || fb.height !== h
    if (first) {
      fb.resize(w, h)
      this.cells = new Uint32Array(w * h)
      this.shines = new Uint32Array(w * h)
    }
    if (first || !this.painted) {
      fb.clear(C.void)
      paint(fb)
      this.painted = true
      if (!first) {
        return
      }
    }
    this.painted = false
    this.light(shown)
  }

  /* The dark of it goes first and the brightest last, as embers do: they redden and sink into what lies behind. */
  private light(shown: number): void {
    const { fb: { pixels, width, height }, inks, cells, shines } = this
    this.cool((1 - shown) * (1 + FIRE.cools) - FIRE.cools)
    this.bloom.process(this.fb)
    const glow = new Uint32Array(this.bloom.rgba.buffer)
    for (let y = 0; y < height; y++) {
      this.between(glow, y)
      const { row } = this
      const last = row.length - 1
      for (let x = 0, k = y * width; x < width; x++, k++) {
        const near = x >> 1
        const shine = blend(row[near], row[Math.min(last, Math.max(0, near + (x & 1) * 2 - 1))])
        const ink = pixels[k] === C.void ? 0 : inks[pixels[k]]
        shines[k] = shine
        cells[k] = ink === 0 ? 0 : lit(ink, shine)
      }
    }
  }

  /* One row of cells between two of the bloom's, whose cells are two of the fire's wide. */
  private between(glow: Uint32Array, y: number): void {
    const { width: w, height: h } = this.bloom
    if (this.row.length !== w) {
      this.row = new Uint32Array(w)
    }
    const near = (y >> 1) * w
    const next = Math.min(h - 1, Math.max(0, (y >> 1) + (y & 1) * 2 - 1)) * w
    for (let k = 0; k < w; k++) {
      this.row[k] = blend(glow[near + k], glow[next + k])
    }
  }

  /* What each colour still is when all that is darker than `out` has gone. */
  private cool(out: number): void {
    for (let k = 0; k < this.inks.length; k++) {
      const c = PALETTE_ABGR[k]
      const f = clamp((BRIGHT[k] - out) / FIRE.cools)
      const g = f * f
      this.inks[k] = f <= 0 ? 0 : packed((c & 0xff) * Math.min(1, f * 1.3), ((c >> 8) & 0xff) * (0.35 * f + 0.65 * g), ((c >> 16) & 0xff) * g)
    }
  }

  /* Over what is there, `full` as long as nothing of it has begun to go. What lies behind is as coarse as the fire itself. */
  lay({ px32, w, h }: Screen, full: boolean): void {
    const { cells, shines } = this
    const wide = this.fb.width
    for (let y = 0, k = 0; y < h; y += FIRE.cell) {
      const row = y * w
      k = (y / FIRE.cell) * wide
      for (let x = row; x < row + w; x += FIRE.cell, k++) {
        const cell = cells[k]
        if (cell !== 0 && full) {
          px32[x] = cell
          px32[x + 1] = cell
        } else if ((cell | shines[k]) !== 0) {
          const under = lit(px32[x], shines[k])
          const ink = cell === 0 ? under : lighter(under, cell)
          px32[x] = ink
          px32[x + 1] = ink
        }
      }
      if (y + 1 < h) {
        px32.copyWithin(row + w, row, row + w)
      }
    }
  }
}

/* Three parts of one light and one of its neighbour, without the opaque byte. */
function blend(near: number, next: number): number {
  const ends = ((near & ENDS) * 3 + (next & ENDS) + 0x20002) >>> 2
  const green = ((near & GREEN) * 3 + (next & GREEN) + 0x200) >>> 2
  return (ends & ENDS) | (green & GREEN)
}

/* A cell with light added to it. */
function lit(ink: number, shine: number): number {
  const r = (ink & 0xff) + (shine & 0xff)
  const g = (ink & 0xff00) + (shine & 0xff00)
  const b = (ink & 0xff0000) + (shine & 0xff0000)
  return (OPAQUE | (b > 0xff0000 ? 0xff0000 : b) | (g > 0xff00 ? 0xff00 : g) | (r > 0xff ? 0xff : r)) >>> 0
}

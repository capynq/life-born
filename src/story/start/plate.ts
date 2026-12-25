import { bayer } from '../base/math'
import type { Screen } from '../base/screen'
import { Bloom } from '../../render/bloom'
import { Framebuffer } from '../../render/framebuffer'
import { C, PALETTE_ABGR } from '../../render/palette'

/* A cell of the bloom is so many of the picture's wide. */
const BLOOM = 4

/* A sheet the game's own painters paint on, laid over Story's picture with its bloom: where it is empty, what lies behind stays. Its own cells may be `coarse` of the picture's wide. */
export class Plate {
  readonly fb = new Framebuffer(8, 8)
  private readonly bloom: Bloom
  private row = new Float32Array(0)

  constructor(private readonly coarse: 1 | 2 = 1) {
    this.bloom = new Bloom(BLOOM / coarse)
  }

  clear(s: Screen): void {
    const w = Math.ceil(s.w / this.coarse)
    const h = Math.ceil(s.h / this.coarse)
    if (this.fb.width !== w || this.fb.height !== h) {
      this.fb.resize(w, h)
    }
    this.fb.clear(C.void)
  }

  /* `shown`: the share of its cells that is left while it goes. */
  lay(s: Screen, shown = 1): void {
    const { pixels, width, height } = this.fb
    for (let y = 0, k = 0; y < height; y++) {
      for (let x = 0; x < width; x++, k++) {
        if (pixels[k] === C.void) {
          continue
        }
        if (shown < 1 && bayer(x, y) >= shown) {
          pixels[k] = C.void
        } else {
          this.cell(s, x, y, PALETTE_ABGR[pixels[k]])
        }
      }
    }
    this.bloom.process(this.fb)
    this.shine(s)
  }

  private cell({ px32, w, h }: Screen, x: number, y: number, ink: number): void {
    if (this.coarse === 1) {
      px32[y * w + x] = ink
      return
    }
    const o = y * 2 * w + x * 2
    const wide = x * 2 + 1 < w
    px32[o] = ink
    if (wide) {
      px32[o + 1] = ink
    }
    if (y * 2 + 1 < h) {
      px32[o + w] = ink
      if (wide) {
        px32[o + w + 1] = ink
      }
    }
  }

  /* The soft light round what is bright, two cells by two at a time: first down between two rows of the bloom, then along. */
  private shine(s: Screen): void {
    const { rgba, width: w, height: h } = this.bloom
    if (this.row.length !== w * 3) {
      this.row = new Float32Array(w * 3)
    }
    for (let y = 0; y < s.h; y += 2) {
      const by = Math.min(h - 1, Math.max(0, (y + 1) / BLOOM - 0.5))
      const fy = by - (by | 0)
      if (mixRows(this.row, rgba, (by | 0) * w * 4, Math.min(h - 1, (by | 0) + 1) * w * 4, fy) > 0) {
        light(s, y, this.row)
      }
    }
  }
}

/* One row between two of the bloom's; the most light there is in it. */
function mixRows(out: Float32Array, rgba: Uint8ClampedArray, a: number, b: number, f: number): number {
  let most = 0
  for (let o = 0, k = 0; o < out.length; o += 3, k += 4) {
    out[o] = rgba[a + k] + (rgba[b + k] - rgba[a + k]) * f
    out[o + 1] = rgba[a + k + 1] + (rgba[b + k + 1] - rgba[a + k + 1]) * f
    out[o + 2] = rgba[a + k + 2] + (rgba[b + k + 2] - rgba[a + k + 2]) * f
    most = Math.max(most, out[o] + out[o + 1] + out[o + 2])
  }
  return most
}

/* Adds the row's light to two rows of the picture. */
function light({ px, w, h }: Screen, y: number, row: Float32Array): void {
  const last = row.length / 3 - 1
  const under = y + 1 < h ? w * 4 : 0
  for (let x = 0; x + 1 < w; x += 2) {
    const bx = Math.min(last, Math.max(0, (x + 1) / BLOOM - 0.5))
    const a = (bx | 0) * 3
    const b = Math.min(last * 3, a + 3)
    const f = bx - (bx | 0)
    const r = row[a] + (row[b] - row[a]) * f
    const g = row[a + 1] + (row[b + 1] - row[a + 1]) * f
    const u = row[a + 2] + (row[b + 2] - row[a + 2]) * f
    if (r + g + u >= 1) {
      const o = (y * w + x) * 4
      add(px, o, r, g, u)
      add(px, o + 4, r, g, u)
      if (under > 0) {
        add(px, o + under, r, g, u)
        add(px, o + under + 4, r, g, u)
      }
    }
  }
}

function add(px: Uint8ClampedArray, o: number, r: number, g: number, b: number): void {
  px[o] += r
  px[o + 1] += g
  px[o + 2] += b
}

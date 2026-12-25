import { packed } from '../../base/math'
import { Screen } from '../../base/screen'
import { SKY } from './look.constants'

/* The far sky as it wheels about whoever hangs on a rock: its light once without its grain, and over that each star by itself, so that nothing in it swims. */
export class TurningSky {
  /* Half as wide as the sheet it is taken from: far enough for every corner of the picture, however it is turned. */
  private half = 0
  private readonly sheet = new Screen()
  /* The light alone, two cells by two at a time. */
  private base: Uint32Array = new Uint32Array(0)
  /* Each star: its place from the pivot, and its ink. */
  private stars = new Int16Array(0)
  private inks = new Uint32Array(0)

  static reach(w: number, h: number, y: number): number {
    return Math.ceil((Math.hypot(w / 2, Math.max(y, h - y)) + 4) / SKY.tile) * SKY.tile
  }

  fits(half: number): boolean {
    return this.half === half
  }

  /* Made in a few steps. `paint` lays the sky on a sheet whose middle is what it will turn about. */
  *making(half: number, paint: (s: Screen) => void): Generator<void> {
    const { sheet } = this
    sheet.size(half * 2, half * 2, false)
    paint(sheet)
    yield
    const mean = means(sheet, null)
    yield
    const calm = means(sheet, mean)
    yield
    const base = spread(calm, half)
    yield
    this.pick(base, half)
    this.base = base
    this.half = half
  }

  private pick(base: Uint32Array, half: number): void {
    const { px, px32 } = this.sheet
    const wide = half * 2
    const places: number[] = []
    const inks: number[] = []
    const under = new Uint8ClampedArray(base.buffer)
    for (let y = 0; y < wide; y++) {
      for (let x = 0; x < wide; x++) {
        const k = (y * wide + x) * 4
        const o = ((y >> 1) * half + (x >> 1)) * 4
        if (px[k] + px[k + 1] + px[k + 2] - under[o] - under[o + 1] - under[o + 2] > SKY.stands * 3) {
          places.push(x - half, y - half)
          inks.push(px32[y * wide + x])
        }
      }
    }
    this.stars = Int16Array.from(places)
    this.inks = Uint32Array.from(inks)
  }

  /* Turned by `a` about a place of the picture. */
  paint(s: Screen, cx: number, cy: number, a: number): void {
    const { base, half, stars, inks } = this
    const { px32: to, w, h } = s
    const c = Math.cos(a)
    const n = Math.sin(a)
    let o = 0
    for (let y = 0; y < h; y++) {
      let u = (-cx * c + (y - cy) * n + half) / 2
      let v = (cx * n + (y - cy) * c + half) / 2
      for (let x = 0; x < w; x++, u += c / 2, v -= n / 2) {
        to[o++] = base[(v | 0) * half + (u | 0)]
      }
    }
    for (let k = 0; k < inks.length; k++) {
      const x = Math.round(cx + stars[k * 2] * c - stars[k * 2 + 1] * n)
      const y = Math.round(cy + stars[k * 2] * n + stars[k * 2 + 1] * c)
      if (x >= 0 && y >= 0 && x < w && y < h) {
        to[y * w + x] = inks[k]
      }
    }
  }
}

/* The mean of each tile; what stands out from an earlier one is held down to it. */
function means({ px, w, h }: Screen, once: Float32Array | null): Float32Array {
  const long = w / SKY.tile
  const out = new Float32Array(long * (h / SKY.tile) * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (Math.floor(y / SKY.tile) * long + Math.floor(x / SKY.tile)) * 3
      const k = (y * w + x) * 4
      for (let i = 0; i < 3; i++) {
        const v = px[k + i]
        out[o + i] += (once === null ? v : Math.min(v, once[o + i] + SKY.over)) / (SKY.tile * SKY.tile)
      }
    }
  }
  return out
}

/* The tiles drawn soft into one another, on a sheet of `half` by `half`. */
function spread(from: Float32Array, half: number): Uint32Array {
  const long = (half * 2) / SKY.tile
  const per = 2 / SKY.tile
  const out = new Uint32Array(half * half)
  const c = [0, 0, 0]
  for (let y = 0; y < half; y++) {
    const v = Math.max(0, Math.min(long - 1.001, (y + 0.5) * per - 0.5))
    const j = v | 0
    for (let x = 0; x < half; x++) {
      const u = Math.max(0, Math.min(long - 1.001, (x + 0.5) * per - 0.5))
      const i = u | 0
      const o = (j * long + i) * 3
      const [fx, fy] = [u - i, v - j]
      for (let k = 0; k < 3; k++) {
        const top = from[o + k] * (1 - fx) + from[o + 3 + k] * fx
        const low = from[o + long * 3 + k] * (1 - fx) + from[o + long * 3 + 3 + k] * fx
        c[k] = top * (1 - fy) + low * fy
      }
      out[y * half + x] = packed(c[0], c[1], c[2])
    }
  }
  return out
}

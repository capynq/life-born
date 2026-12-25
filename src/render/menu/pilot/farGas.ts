import { hash32 } from '../../../sim/rng'
import { bayer } from '../../dither'
import type { Framebuffer } from '../../framebuffer'
import { C } from '../../palette'

const UNIT = 1 / 4294967296
const OCTAVES = [{ cell: 90, share: 0.52 }, { cell: 41, share: 0.28 }, { cell: 17, share: 0.2 }] as const

function noise(x: number, y: number, cell: number, seed: number): number {
  const i = Math.floor(x / cell)
  const j = Math.floor(y / cell)
  const p = x / cell - i
  const q = y / cell - j
  const u = p * p * (3 - 2 * p)
  const v = q * q * (3 - 2 * q)
  const at = (a: number, b: number): number => hash32(hash32(a + 4096, seed), b + 4096) * UNIT
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * u
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u
  return top + (low - top) * v
}

export interface FarGasLook {
  seed: number
  inks: readonly number[]
  /* The value under which it is empty, and how steeply it thickens. */
  from: number
  gain: number
}

/* Old dim gas far behind everything: one still picture round a middle, painted once and laid under each frame. */
export class FarGas {
  private readonly ink: Uint8Array
  private readonly rows: number
  private made = 0

  constructor(readonly halfW: number, readonly halfH: number, private readonly look: FarGasLook) {
    this.rows = halfH * 2
    this.ink = new Uint8Array(halfW * 2 * this.rows)
  }

  /* Rows from the middle outward until `budgetMs` is spent, one at the least; true once all are painted. */
  bake(budgetMs = Number.POSITIVE_INFINITY): boolean {
    const until = performance.now() + budgetMs
    while (this.made < this.rows) {
      const k = this.made++
      this.row(k % 2 === 0 ? this.halfH + k / 2 : this.halfH - (k + 1) / 2)
      if (performance.now() >= until) {
        break
      }
    }
    return this.made >= this.rows
  }

  private row(y: number): void {
    const { halfW, halfH, look } = this
    const w = halfW * 2
    const last = look.inks.length - 1
    for (let x = 0; x < w; x++) {
      let v = 0
      for (let n = 0; n < OCTAVES.length; n++) {
        v += noise(x - halfW, y - halfH, OCTAVES[n].cell, look.seed + n) * OCTAVES[n].share
      }
      const level = Math.max(0, Math.min(last, (v - look.from) * look.gain * last))
      this.ink[y * w + x] = look.inks[Math.min(last, Math.floor(level + bayer(x, y)))]
    }
  }

  /* `shown`: the share of its cells that is left while it goes. */
  draw(fb: Framebuffer, cx: number, cy: number, shown = 1): void {
    const { halfW, halfH, ink } = this
    const w = halfW * 2
    const ox = Math.round(cx) - halfW
    const oy = Math.round(cy) - halfH
    const x0 = Math.max(0, ox)
    const x1 = Math.min(fb.width, ox + w)
    for (let y = Math.max(0, oy); x1 > x0 && y < Math.min(fb.height, oy + this.rows); y++) {
      const from = (y - oy) * w + x0 - ox
      fb.pixels.set(ink.subarray(from, from + x1 - x0), y * fb.width + x0)
      for (let x = x0; shown < 1 && x < x1; x++) {
        if (bayer(x, y) >= shown) {
          fb.pixels[y * fb.width + x] = C.void
        }
      }
    }
  }
}

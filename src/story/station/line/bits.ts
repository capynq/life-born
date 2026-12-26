import { hash, type RGB } from '../../base/math'
import { BITS, PLATES } from './line.constants'
import { INK } from '../../line/line.constants'
import type { Strike } from './scrap'

export interface Bit { x: number; y: number; vx: number; vy: number; left: number; lasts: number; c: RGB; size: number }

/* Sparks where a hook bites or steel strikes steel, and what is left of a crate. */
export class Bits {
  readonly all: Bit[] = []
  private n = 0

  /* About the way they fly off, `wide` to either side of it. */
  throw(at: { x: number; y: number }, way: number, wide: number, many: number, c: RGB, more: { pace?: number; lasts?: number; size?: number; vx?: number; vy?: number } = {}): void {
    const { pace = BITS.pace, lasts = BITS.lasts, size = 1, vx = 0, vy = 0 } = more
    for (let k = 0; k < many && this.all.length < BITS.most; k++) {
      const n = this.n++
      const a = way + (hash(n, 1) - 0.5) * 2 * wide
      const v = pace * (0.3 + 0.9 * hash(n, 2))
      const s = lasts * (0.5 + 0.7 * hash(n, 3))
      this.all.push({ x: at.x, y: at.y, vx: vx + Math.cos(a) * v, vy: vy + Math.sin(a) * v, left: s, lasts: s, c, size })
    }
  }

  /* What floats has struck something: sparks, and the plates of what broke. */
  struck(all: readonly Strike[]): void {
    for (const { x, y, hard, way, broke, both } of all) {
      const many = 1 + Math.floor(hard / (both ? 8 : 25))
      this.throw({ x, y }, way, both ? Math.PI : 1.3, Math.min(both ? BITS.knock : BITS.strike, many), INK.spark)
      if (broke) {
        this.throw({ x, y }, way, 2.6, BITS.breaks, PLATES[0], { size: 2, lasts: BITS.plates, pace: hard * 0.5 })
        this.throw({ x, y }, way, 2.6, BITS.breaks / 2, PLATES[1], { size: 1, lasts: BITS.plates, pace: hard * 0.7 })
      }
    }
  }

  /* He himself struck the hull, `dx` and `dy` faster than before: with some speed there are sparks. */
  hit({ x, y }: { x: number; y: number }, dx: number, dy: number, { vx, vy }: { vx: number; vy: number }): void {
    const hard = Math.hypot(dx, dy)
    if (hard > 40) {
      this.throw({ x: x - (dx / hard) * 6, y: y - (dy / hard) * 8 }, Math.atan2(dy, dx), 1.2, BITS.strike, INK.spark, { vx: vx * 0.3, vy: vy * 0.3 })
    }
  }

  step(dt: number): void {
    for (let k = this.all.length - 1; k >= 0; k--) {
      const b = this.all[k]
      b.left -= dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.left <= 0) {
        this.all.splice(k, 1)
      }
    }
  }
}

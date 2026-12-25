import { hash, TAU } from '../base/math'
import { BIT, KNOT, MOST_BITS, THREAD } from './trail.constants'

export type BitKind = (typeof BIT)[keyof typeof BIT]

/* What she leaves behind: a thread of light that bends as she turned, and loose bits. Rings of numbers, so that nothing is made or thrown away in flight. */
export class Trail {
  /* The knots of the thread, the oldest overwritten; `head` is where the next one goes. */
  readonly knots = new Float32Array(THREAD.most * KNOT.cells)
  head = 0
  laid = 0
  private since = 0
  readonly bx = new Float32Array(MOST_BITS)
  readonly by = new Float32Array(MOST_BITS)
  private readonly bvx = new Float32Array(MOST_BITS)
  private readonly bvy = new Float32Array(MOST_BITS)
  readonly age = new Float32Array(MOST_BITS)
  readonly life = new Float32Array(MOST_BITS)
  readonly size = new Float32Array(MOST_BITS)
  readonly kind = new Uint8Array(MOST_BITS)
  private next = 0
  private count = 0

  /* The place in `knots` of the k-th newest, or -1. */
  knotAt(k: number): number {
    return k >= this.laid ? -1 : ((this.head - 1 - k + THREAD.most * 2) % THREAD.most) * KNOT.cells
  }

  /* Whether it is time for the next knot. */
  due(dt: number): boolean {
    const now = this.since + dt
    this.since = now % THREAD.every
    return now >= THREAD.every
  }

  knot(x: number, y: number, vx: number, vy: number, a: number, heading: number, wide: number): void {
    const o = this.head * KNOT.cells
    const k = this.knots
    k[o + KNOT.x] = x
    k[o + KNOT.y] = y
    k[o + KNOT.vx] = vx
    k[o + KNOT.vy] = vy
    k[o + KNOT.a] = a
    k[o + KNOT.age] = 0
    k[o + KNOT.nx] = -Math.sin(heading)
    k[o + KNOT.ny] = Math.cos(heading)
    k[o + KNOT.wide] = wide
    this.head = (this.head + 1) % THREAD.most
    this.laid = Math.min(THREAD.most, this.laid + 1)
  }

  bit(x: number, y: number, vx: number, vy: number, life: number, kind: BitKind, size = 1): void {
    const n = this.next
    this.next = (n + 1) % MOST_BITS
    this.bx[n] = x
    this.by[n] = y
    this.bvx[n] = vx
    this.bvy[n] = vy
    this.age[n] = 0
    this.life[n] = life
    this.kind[n] = kind
    this.size[n] = size
  }

  /* Dust off a stone that was hit. */
  scatter(x: number, y: number, vx: number, vy: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const q = this.count++
      const a = hash(q, 41) * TAU
      const v = 8 + hash(q, 42) * 34
      this.bit(x, y, vx + Math.cos(a) * v, vy + Math.sin(a) * v, 0.7 + hash(q, 43) * 1.2, BIT.grit, 0.7 + hash(q, 44) * 1.4)
    }
  }

  step(dt: number): void {
    const k = this.knots
    for (let n = 0; n < this.laid; n++) {
      const o = n * KNOT.cells
      k[o + KNOT.age] += dt
      k[o + KNOT.x] += k[o + KNOT.vx] * dt
      k[o + KNOT.y] += k[o + KNOT.vy] * dt
    }
    const slow = Math.exp(-dt * 1.4)
    for (let n = 0; n < MOST_BITS; n++) {
      if (this.age[n] >= this.life[n]) {
        continue
      }
      this.age[n] += dt
      this.bx[n] += this.bvx[n] * dt
      this.by[n] += this.bvy[n] * dt
      this.bvx[n] *= slow
      this.bvy[n] *= slow
    }
  }

  clear(): void {
    this.laid = 0
    this.life.fill(0)
  }
}

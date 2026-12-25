import { hash, TAU } from '../../base/math'
import { FLAT, STEPS, WAVES } from './look.constants'

/* A great rock's own form, in cells of its ground: `r` half its width, wider than it is high. */
export interface Shape {
  seed: number
  r: number
}

/* How far it goes at each bearing, before it is pressed flat. */
export class Outline {
  private readonly far: Float32Array
  /* The highest place of each column, from `left` on. */
  readonly ridge: Float32Array
  readonly left: number

  constructor(readonly shape: Shape) {
    const { seed, r } = shape
    const turn = hash(seed, 11) * TAU
    this.far = Float32Array.from({ length: STEPS }, (_, k) => WAVES.reduce((sum, [n, high, s]) => sum + high * Math.sin((k / STEPS) * TAU * n + turn * s), 0.93) * r)
    this.left = -Math.ceil(r * 1.1)
    this.ridge = new Float32Array(-this.left * 2 + 1).fill(NaN)
    this.draw()
  }

  /* The ground as it was before anything was dug. */
  heal(): void {
    this.ridge.fill(NaN)
    this.draw()
  }

  private draw(): void {
    for (let k = 0; k <= STEPS * 2; k++) {
      const [x, y] = this.place(-Math.PI + (k / STEPS / 2) * Math.PI)
      const o = Math.floor(x) - this.left
      this.ridge[o] = Number.isNaN(this.ridge[o]) ? y : Math.min(this.ridge[o], y)
    }
  }

  private place(a: number): [number, number] {
    const e = this.edge(a)
    return [Math.cos(a) * e, Math.sin(a) * e * FLAT]
  }

  edge(a: number): number {
    const k = (((a / TAU) % 1) + 1) * STEPS
    return this.far[Math.floor(k) % STEPS]
  }

  /* How far it goes toward a true bearing. */
  reach(way: number): number {
    const u = Math.cos(way)
    const v = Math.sin(way) / FLAT
    return this.edge(Math.atan2(v, u)) / Math.hypot(u, v)
  }

  /* The ground under a column, NaN beyond its ends. */
  top(x: number): number {
    return this.ridge[Math.floor(x) - this.left] ?? NaN
  }

  /* The ground is lower from now on, in the columns from one on. */
  dig(from: number, to: (x: number) => number, n: number): void {
    for (let x = from; x < from + n; x++) {
      const o = x - this.left
      this.ridge[o] = Math.max(this.ridge[o], to(x))
    }
  }

  /* Its first and last column. */
  get ends(): readonly [number, number] {
    const { ridge, left } = this
    let a = 0
    let b = ridge.length - 1
    while (Number.isNaN(ridge[a])) {
      a++
    }
    while (Number.isNaN(ridge[b])) {
      b--
    }
    return [a + left, b + left]
  }
}

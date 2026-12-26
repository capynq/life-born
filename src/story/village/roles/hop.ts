import { HOP } from './roles.constants'

/* A hop for joy, one or some, each lower than the one before; the first of one who was changed shines. */
export class Hop {
  private t = Infinity
  private times = 0
  private shine = 0

  /* `after` so many seconds; `shine` is how strongly he lights up. */
  start(times: number, after = 0, shine = 0): void {
    this.t = -after
    this.times = times
    this.shine = shine
  }

  step(dt: number): void {
    this.t += dt
  }

  get going(): boolean {
    return this.t < HOP.lasts * this.times
  }

  /* So many cells he is off the ground. */
  get up(): number {
    if (this.t < 0 || !this.going) {
      return 0
    }
    const nth = Math.floor(this.t / HOP.lasts)
    return Math.sin((this.t / HOP.lasts - nth) * Math.PI) * HOP.high * (HOP.falls[nth] ?? 0)
  }

  /* 0 to 1: how much of him is light. It comes at once and goes slowly. */
  get lit(): number {
    return this.t < 0 || this.t > HOP.shines ? 0 : this.shine * (1 - this.t / HOP.shines)
  }
}

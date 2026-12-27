import { clamp } from '../../base/math'
import type { Lamp } from '../look/lights'
import type { Dead } from './faultPlan'
import { LIVES } from './faults.constants'

const { nextS, comesS, steps } = LIVES

/* A room that lives again: how far each of its lamps has come up, one after the other. */
export class Life {
  /* `s`: seconds since it was mended. */
  constructor(readonly dead: Dead, private s: number) {}

  get forS(): number {
    return this.s
  }

  /* How bright the lamp of that number is, 0 to 1. */
  bright(k: number): number {
    return Math.floor(clamp((this.s - k * nextS) / comesS) * steps) / steps
  }

  get all(): boolean {
    return this.s >= this.lastS
  }

  /* When the last of them is up. */
  get lastS(): number {
    return (this.dead.lamps.length - 1) * nextS + comesS
  }

  get lamps(): Lamp[] {
    const { r, z, a, c } = LIVES
    return this.dead.lamps.map(({ x, y }, k) => ({ x, y, r, z, c, a: a * (this.dead.dims ?? 1) * this.bright(k) })).filter((l) => l.a > 0)
  }

  /* True when it looks another way than before. */
  step(dt: number): boolean {
    const was = this.look
    this.s += dt
    return this.look !== was
  }

  /* How much of the frost is left. */
  get frost(): number {
    return 1 - Math.floor(clamp(this.s / LIVES.meltsS) * LIVES.melts) / LIVES.melts
  }

  private get look(): number {
    return this.dead.lamps.reduce((n, _, k) => n * 9 + this.bright(k) * steps, 0) * 10 + this.frost * LIVES.melts
  }
}

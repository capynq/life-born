import { SHAKE } from '../rock.constants'

/* The picture shakes, and soon no more. */
export class Shake {
  private a = 0
  private t = 0

  by(a: number): void {
    this.a = Math.max(this.a, a)
  }

  step(dt: number): void {
    this.t += dt
    this.a *= Math.exp(-dt * SHAKE.dies)
  }

  get y(): number {
    return Math.round(this.a * SHAKE.by * Math.sin(this.t * SHAKE.turns))
  }
}

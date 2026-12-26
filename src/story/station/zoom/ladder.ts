import { clamp } from '../../base/math'
import { NEAR } from '../../land/near/near.constants'
import { RUNGS, THERE } from './zoom.constants'

/* One nearness that the wheel moves by shares, as on a ground, and that comes to rest on the next rung the way it was turned. */
export class Ladder {
  /* How large a cell of the station is in the picture; on a rung exactly that. */
  z: number
  private now: number
  private to: number
  private way = 0
  private idle = Infinity
  private readonly rungs: readonly number[]

  constructor(readonly least: number, z: number) {
    this.rungs = RUNGS.filter((k) => k >= least)
    this.z = z
    this.now = this.to = Math.log(z)
  }

  get rests(): boolean {
    return this.way === 0 && this.now === this.to
  }

  /* All of it is seen, and the view stands there. */
  get whole(): boolean {
    return this.rests && this.z === this.least
  }

  put(z: number): void {
    this.z = z
    this.now = this.to = Math.log(z)
    this.way = 0
  }

  goes(z: number): void {
    this.to = Math.log(z)
    this.way = 0
  }

  /* More than 0 draws the view back. */
  turn(notches: number): void {
    if (notches === 0) {
      return
    }
    this.to = clamp(this.to - notches * NEAR.notch, Math.log(this.least), Math.log(RUNGS[RUNGS.length - 1]))
    this.way = -Math.sign(notches)
    this.idle = 0
  }

  /* `calm`: it is there at a stroke. */
  step(dt: number, calm: boolean): void {
    this.idle += dt
    if (this.way !== 0 && (calm || this.idle > NEAR.rests)) {
      this.goes(this.next(Math.exp(this.to)))
    }
    if (this.now === this.to) {
      return
    }
    const fastest = NEAR.fastest * dt
    this.now += clamp((this.to - this.now) * (1 - Math.exp(-dt * NEAR.eager)), -fastest, fastest)
    if (calm || Math.abs(this.to - this.now) < NEAR.still) {
      this.now = this.to
    }
    const z = Math.exp(this.now)
    this.z = this.rungs.find((k) => Math.abs(Math.log(k) - this.now) < THERE) ?? z
  }

  private next(z: number): number {
    const { rungs, way } = this
    return (way > 0 ? rungs.find((k) => k >= z * (1 - NEAR.slack)) : [...rungs].reverse().find((k) => k <= z * (1 + NEAR.slack))) ?? (way > 0 ? rungs[rungs.length - 1] : this.least)
  }
}

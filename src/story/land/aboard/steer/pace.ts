import { clamp } from '../../../base/math'
import { AGE, type Age } from './night'
import { FASTEST, PACE, PACES } from './steer.constants'

const LAST = PACES.length - 1

/* How fast the years go by. Each sleep begins at the gentlest pace at which something comes to pass before his eyes. */
export class Pace {
  step: number = PACE.wild
  /* The fastest there is here. */
  most: number = LAST
  /* Seconds since a hand asked for more than there is, or Infinity; and which way. */
  refused = { ago: Infinity, by: 0 }
  /* The years do not run, though he sleeps: there is no pace to change. */
  rests = false

  begin(age: Age): void {
    this.rests = false
    this.bound(age)
    this.step = age.at < AGE.village ? PACE.wild : PACE.homes
    this.refused = { ago: Infinity, by: 0 }
  }

  private bound({ at }: Age): void {
    this.most = FASTEST[at] ?? LAST
  }

  /* Whether it has changed. */
  turn(dt: number, by: number, age: Age): boolean {
    const was = this.step
    this.bound(age)
    this.refused.ago += dt
    if (by !== 0 && (this.rests || this.step + by !== clamp(this.step + by, 0, this.most))) {
      this.refused = { ago: 0, by }
    }
    this.step = clamp(was + (this.rests ? 0 : by), 0, this.most)
    return this.step !== was && !this.rests
  }

  /* The pace that is seen, -1 while the years rest. */
  get seen(): number {
    return this.rests ? -1 : this.step
  }

  get rate(): number {
    return PACES[this.step]
  }
}

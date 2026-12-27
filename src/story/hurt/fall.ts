import { clamp } from '../base/math'
import { DOWN } from './hurt.constants'

/* Where he falls, and what it takes to wake him elsewhere. */
export interface FallOf {
  /* He lies there and can do nothing. */
  lies(s: number): void
  /* It is dark: he is brought to where he wakes. */
  wakes(): void
}

/* Too much at once: he lies there, it grows dark, and he wakes where he is tended to. The same on a ground and on a station. */
export class Falling {
  private s = -1

  constructor(private readonly of: FallOf) {}

  get on(): boolean {
    return this.s >= 0
  }

  begin(): void {
    this.s = 0
  }

  /* How dark it is while he still lies where he fell, 0 to 1. */
  get dark(): number {
    return this.on ? clamp((this.s - DOWN.lies) / DOWN.darkens) : 0
  }

  /* One step of time; true while he lies there. */
  step(dt: number): boolean {
    if (!this.on) {
      return false
    }
    this.s += dt
    if (this.s < DOWN.lies + DOWN.darkens + DOWN.dark) {
      this.of.lies(this.s)
      return true
    }
    this.s = -1
    this.of.wakes()
    return true
  }
}

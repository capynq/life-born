import { clamp } from '../base/math'
import type { Light } from '../map/stars/reach'
import { CHARGE } from './jump.constants'

/* The light gathers in her for as long as one holds on to one star. Let go and it is called off. */
export class Charge {
  /* 0 to 1; at 1 she leaps. */
  share = 0
  to: Light | null = null
  /* How far space is drawn to her. It goes with the light; let go, it swings back past its rest and to and fro, less each time. */
  drawn = 0
  private speed = 0

  /* `calm`: nothing swings. */
  constructor(private readonly calm = false) {}

  /* `on`: the open star held on now, null when nothing is held. True once, when she is full. */
  step(dt: number, on: Light | null, fuel: number): boolean {
    if (on !== null && on.id !== this.to?.id) {
      this.share = 0
    }
    if (on !== null) {
      this.to = on
      this.share = clamp(this.share + dt / (CHARGE.holdS + CHARGE.dryS * (1 - fuel)))
      this.follow(dt)
      return this.share >= 1
    }
    this.share = clamp(this.share - (dt * CHARGE.sinks) / CHARGE.holdS)
    if (this.share === 0) {
      this.to = null
    }
    this.swing(dt)
    return false
  }

  private follow(dt: number): void {
    this.drawn = this.calm ? this.share : this.drawn + (this.share - this.drawn) * Math.min(1, dt * CHARGE.follows)
    this.speed = 0
  }

  /* A spring that goes past its rest; small steps, for a slow page must not throw it. */
  private swing(dt: number): void {
    if (this.calm || Math.abs(this.drawn) + Math.abs(this.speed) * CHARGE.rest < CHARGE.rest) {
      this.drawn = this.calm ? this.share : 0
      this.speed = 0
      return
    }
    const steps = Math.ceil(dt / CHARGE.stepS)
    for (let k = 0; k < steps; k++) {
      this.speed -= (this.drawn * CHARGE.springs + this.speed * CHARGE.tires) * (dt / steps)
      this.drawn += this.speed * (dt / steps)
    }
  }
}

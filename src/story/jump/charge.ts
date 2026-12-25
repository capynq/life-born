import { clamp } from '../base/math'
import type { Light } from '../map/stars/reach'
import { CHARGE } from './jump.constants'

/* The light gathers in her for as long as one holds on to one star. Let go and it is called off. */
export class Charge {
  /* 0 to 1; at 1 she leaps. */
  share = 0
  to: Light | null = null

  /* `on`: the open star held on now, null when nothing is held. True once, when she is full. */
  step(dt: number, on: Light | null, fuel: number): boolean {
    if (on !== null && on.id !== this.to?.id) {
      this.share = 0
    }
    if (on !== null) {
      this.to = on
      this.share = clamp(this.share + dt / (CHARGE.holdS + CHARGE.dryS * (1 - fuel)))
      return this.share >= 1
    }
    this.share = clamp(this.share - (dt * CHARGE.sinks) / CHARGE.holdS)
    if (this.share === 0) {
      this.to = null
    }
    return false
  }
}

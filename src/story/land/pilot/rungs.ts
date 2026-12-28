import type { Held } from '../../hands/held'
import { LADDER } from '../land.constants'
import type { Pilot } from './pilot'

/* His way down her ladder, rung by rung, with what he bears over his head. */
export class Rungs {
  private on = false

  constructor(private readonly pilot: Pilot) {}

  start(): void {
    const { pilot } = this
    pilot.climb = LADDER.from
    pilot.face = 'back'
    this.on = true
  }

  stop(): void {
    this.on = false
  }

  /* So far up that a leap from it is one. */
  get high(): boolean {
    return this.on && this.pilot.climb > LADDER.leaps
  }

  /* True while he is on it; whatever lifts him off ends it. */
  step(dt: number, held: Held): boolean {
    const { pilot } = this
    if (!this.on || pilot.climb <= 0 || pilot.aloft) {
      this.on = false
      return false
    }
    pilot.climb = Math.max(0, pilot.climb - dt * LADDER.down)
    pilot.gait += dt * 2
    if (held.item !== null) {
      held.climb(dt, pilot.climb)
    }
    if (pilot.climb === 0) {
      this.on = false
      pilot.stop()
    }
    return true
  }
}

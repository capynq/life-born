import { TRIP_CATCH_PER_S, TRIP_FAST_RATE, TRIP_JUMP_S, TRIP_JUMP_YEARS, TRIP_STEP_MAX_S } from './systemTraffic.constants'

/* The world year the real trips are drawn on (LB-133 sysTrips). The frame's year is the civ loop's, which moves in whole years (once every four seconds at 3 months a second), while a trip of the watched system lasts weeks to a few years: the craft need a year that moves every frame. It runs on the commanded years a second and stays between the frame's year and the next whole year (the sim's true year is in that span): it holds at the next year when the sim lags, closes a gap behind the frame's year at TRIP_CATCH_PER_S of it a second (never a snap, never backwards), and jumps only on a load or a big clock change (above TRIP_FAST_RATE it follows the frame's year). Paused (rate 0) it stands. `pace` is the last moving rate, so a paused craft keeps its place and its lane's side of the handover. Pure: wall seconds come in. */
export class TripClock {
  year = Number.NaN
  pace = 0
  private frameYear = Number.NaN
  private lastAt = Number.NaN

  step(frameYear: number, rate: number, at: number): number {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(TRIP_STEP_MAX_S, Math.max(0, at - this.lastAt))
    this.lastAt = at
    const moving = rate > 0
    if (moving) {
      this.pace = rate
    }
    const gap = frameYear - this.year
    if (Number.isNaN(this.year) || frameYear < this.frameYear || gap > TRIP_JUMP_YEARS + TRIP_JUMP_S * rate || (rate > TRIP_FAST_RATE && gap > 0)) {
      this.year = frameYear
    } else if (moving) {
      const ahead = this.year + rate * dt
      const behind = frameYear - ahead
      this.year = Math.min(frameYear + 1, behind > 0 ? ahead + behind * Math.min(1, TRIP_CATCH_PER_S * dt) : ahead)
    }
    this.frameYear = frameYear
    return this.year
  }
}

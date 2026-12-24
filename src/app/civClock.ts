import { CLOCK_STALE_S, EXTRAP_MAX_S } from './civTraffic.constants'

/* The civ layer's own copy of the world clock (LB-133 step 2). `frame.worldYear` is the civ loop's year, the one the ship rows' launch and arrive years are in, but it moves only when a frame arrives (and by whole years), so the clock carries it forward between frames by the commanded years a second, at most EXTRAP_MAX_S, and never backwards; within the frame's whole year it runs on evenly, so a ship does not step from year to year at a slow clock. A paused game (rate 0) or a clock that has had no frame for CLOCK_STALE_S is still: ships stand, flow dots hold. `flow` is the seconds the traffic has moved, the clock the flow dots ride; `run` the seconds the clock has run, reduced motion or not, the clock a streak glides on, so a paused streak stands. */
export class CivClock {
  year = 0
  rate = 0
  flow = 0
  run = 0
  /* The world years the traffic has moved (rate times wall time, still while paused or under reduced motion): the clock a craft on a hop of real length rides, smooth where the frame's year moves in whole years. `pace` is the last moving rate, so a paused hop keeps its form. */
  years = 0
  pace = 0
  moving = false
  private base = Number.NaN
  private baseAt = 0
  private lastAt = Number.NaN

  /* A frame's world year and commanded years a second at wall second `at`. True when the year went backwards (a new universe or a load): nothing carried from before applies. */
  note(worldYear: number, yearsPerSecond: number, at: number): boolean {
    const rewound = !Number.isNaN(this.base) && worldYear < this.base
    if (rewound || Number.isNaN(this.base)) {
      this.year = worldYear
    }
    this.base = worldYear
    this.baseAt = at
    this.rate = yearsPerSecond > 0 ? yearsPerSecond : 0
    if (this.rate > 0) {
      this.pace = this.rate
    }
    return rewound
  }

  step(at: number, still = false): void {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(EXTRAP_MAX_S, Math.max(0, at - this.lastAt))
    this.lastAt = at
    if (Number.isNaN(this.base)) {
      return
    }
    const age = Math.max(0, at - this.baseAt)
    this.moving = this.rate > 0 && age < CLOCK_STALE_S
    const ahead = this.moving ? this.rate * Math.min(age, EXTRAP_MAX_S) : 0
    const on = this.moving ? this.year + this.rate * dt : this.year
    this.year = Math.max(this.year, this.base + ahead, Math.min(on, this.base + ahead + 1))
    if (this.moving) {
      this.run += dt
      if (!still) {
        this.flow += dt
        this.years += this.rate * dt
      }
    }
  }
}

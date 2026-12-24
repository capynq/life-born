import { FRAME_MOST_S, OUT_OF_SIGHT_S, STALL_S, STANDS_S, STEP_HZ, STEP_LEAST_HZ, STEP_R, WAY_LEAST_S, WAY_MOST_S } from './way.constants'

/* The seconds the picture of a home world has had to change in: wall time while the time of the world drawn moves, so a pause holds a change where it is. Frames that stay out for long (a hidden tab) pass on it in full, so every globe finds it was away. `still` (reduced motion) shows each state at once. One clock for the page, stepped once a frame. */
export class WayClock {
  now = 0
  still = false
  private stoodS = 0
  private paused = false
  private lastAt = Number.NaN
  private lastTime = Number.NaN

  /* Whether the world is at rest: what lands now is shown as it is. A world that should run and does not is only late, until it has been so for long (an ask that holds it). */
  get stands(): boolean {
    return this.stoodS >= (this.paused ? STANDS_S : STALL_S)
  }

  /* `rate`: the pace the player's clock is set to, 0 while paused. */
  step(time: number, atS: number, still: boolean, rate = 0): void {
    const gap = Number.isNaN(this.lastAt) ? 0 : Math.max(0, atS - this.lastAt)
    const runs = time !== this.lastTime
    this.now += runs ? (gap > OUT_OF_SIGHT_S ? gap : Math.min(FRAME_MOST_S, gap)) : 0
    this.stoodS = runs ? 0 : this.stoodS + gap
    this.still = still
    this.paused = rate === 0
    this.lastAt = atS
    this.lastTime = time
  }
}

export const wayClock = new WayClock()

/* How long a change takes that comes this long after the one before. */
function spanAfter(gap: number): number {
  return Math.min(WAY_MOST_S, Math.max(WAY_LEAST_S, gap))
}

/* The step of the way a globe of radius R is drawn at. */
function wayStep(now: number, R: number): number {
  return Math.floor(now * Math.max(STEP_LEAST_HZ, STEP_HZ * Math.min(1, (STEP_R / R) ** 2)))
}

/* When one globe draws its changes: `stamp` moves once a step while something is on its way, and only then. */
export class WayPace {
  stamp = 0
  /* Whether the globe had not been drawn for a while when it was last asked. */
  away = true
  private seenAt = -Infinity
  private fedAt = -Infinity
  private step = -1

  /* Whether the state found now is to be shown as it is: under reduced motion, and on a globe not drawn for a while. */
  jumps(): boolean {
    this.away = wayClock.now - this.seenAt > OUT_OF_SIGHT_S
    this.seenAt = wayClock.now
    return this.away || wayClock.still
  }

  /* Whether a change came as the clock stopped and has not begun: it is to be shown as it ends, not held at its start. */
  held(): boolean {
    return wayClock.stands && this.fedAt === wayClock.now
  }

  /* The time a change known now is given. */
  span(): number {
    const span = spanAfter(wayClock.now - this.fedAt)
    this.fedAt = wayClock.now
    return span
  }

  tick(R: number): void {
    const step = wayStep(wayClock.now, R)
    this.stamp += step === this.step ? 0 : 1
    this.step = step
  }

  forget(): void {
    this.seenAt = -Infinity
  }
}

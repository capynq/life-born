import { FERRIES_KEPT, PACE_EASE, PACE_MOST, PACE_OVER_S } from './stations.constants'

/* How fast a home's ground turns and its globe's clock runs for each second of the stations' clock (LB-143). The three part at every rung: at the slow ones the globe's clock follows the world year and nearly stands while a slow turn of the view's own moves the ground, at the fast ones it runs ahead. So the paces are read from what the home did since the last reading. */
export interface GroundPace {
  /* Turns of the ground a second, and seconds of the globe a second. */
  spin: number
  run: number
}

export interface GroundNow {
  key: number
  clock: number
  time: number
  turns: number
  /* Seconds of the globe's clock in one turn; 0 where it does not turn by it. */
  day: number
}

interface Kept extends GroundPace {
  clock: number
  time: number
  more: number
  /* The clocks of the last look. */
  last: number
  stood: number
  read: boolean
}

const kept = new Map<number, Kept>()

const wrapped = (turns: number): number => turns - Math.round(turns)
const within = (v: number): number => Math.min(PACE_MOST, Math.max(-PACE_MOST, v))

export function forgetPaces(): void {
  kept.clear()
}

/* The globe's clock was set on by `by` seconds without the ground having turned so far. */
export function shiftPace(key: number, by: number): void {
  const k = kept.get(key)
  if (k !== undefined) {
    k.time += by
    k.stood += by
  }
}

/* The home's paces now; until it has been watched for a moment, those of a world whose clock runs with the stations'. */
export function groundPace(now: GroundNow): GroundPace {
  const { key, clock, time, turns, day } = now
  const byClock = day > 0 ? 1 / day : 0
  const more = turns - time * byClock
  const k = kept.get(key)
  if (k === undefined) {
    const first: Kept = { spin: byClock, run: 1, clock, time, more, last: clock, stood: time + more, read: false }
    kept.set(key, first)
    if (kept.size > FERRIES_KEPT) {
      kept.delete(kept.keys().next().value as number)
    }
    return first
  }
  const over = clock - k.clock
  if (over >= PACE_OVER_S) {
    const run = (time - k.time) / over
    const spin = within(run * byClock + wrapped(more - k.more) / over)
    const ease = k.read ? PACE_EASE : 1
    k.run += (run - k.run) * ease
    k.spin += (spin - k.spin) * ease
    k.read = true
  }
  /* While the stations stand, what the globe does is no pace of theirs. */
  if (over >= PACE_OVER_S || clock < k.last || (clock === k.last && time + more !== k.stood)) {
    k.clock = clock
    k.time = time
    k.more = more
  }
  k.last = clock
  k.stood = time + more
  return k
}

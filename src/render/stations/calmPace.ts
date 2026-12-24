import { RING_PERIOD } from '../../surface/homeRing.constants'
import { smoothstep } from '../flight'
import { shiftPace } from './groundPace'
import { CALM_AGAIN, FERRY_FADE_S, FERRY_MOST_SPIN, HOMES_KEPT, PACE_WATCH_S, RING_BEHIND_S, RING_MOST_RUN, SLIP_MOST, UNSEEN_S } from './stations.constants'

/* What a home's stations and ferries go by when its globe runs fast (LB-143). At a fast clock the ground and the home ring whirl, and a craft bound to them would be thrown round the world in a frame or two. So a station on a ring goes round no faster than RING_MOST_RUN, and finds its place on the ring again once it can; and ferries fly over a ground of their own that never turns faster than FERRY_MOST_SPIN: when the real one leaves it behind they fade out, and when it is calm again each comes back at its dock or off the ground. */
export interface Calm {
  /* The seconds that turn the ring for the stations, and how fast those run. */
  time: number
  run: number
  /* The seconds of the globe as the ferries have it. */
  ground: number
}

/* The clocks of one look at a home: the stations' own, the globe's and the real one. */
export interface HomeClocks {
  clock: number
  time: number
  wall: number
}

interface Kept extends Calm {
  clock: number
  wall: number
  /* The globe's seconds at the last look, and their pace; NaN until they were seen to move. */
  real: number
  pace: number
  /* The seconds since the look before, and whether the stations' clock stood in them though the globe turned, as with reduced motion. */
  step: number
  stood: boolean
  fast: boolean
  fade: number
  /* A ferry has been shown; and they have been away, so each waits for its dock or the ground. */
  flown: boolean
  away: boolean
  back: Map<number, number>
}

const kept = new Map<number, Kept>()

const within = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v))

export function forgetCalm(): void {
  kept.clear()
}

/* The stations go with the ring while they can keep up and on at their own pace while they cannot; then forward to their place on it, or wait for it when it is only a little behind. */
function rideRing(k: Kept, moved: number): void {
  const most = RING_MOST_RUN * k.step
  k.run = within(k.pace, -RING_MOST_RUN, RING_MOST_RUN)
  if (Math.abs(k.pace) > RING_MOST_RUN) {
    k.time += Math.sign(k.pace) * most
    return
  }
  const ahead = k.real - k.time + RING_BEHIND_S
  const gap = ahead - Math.floor(ahead / RING_PERIOD) * RING_PERIOD - RING_BEHIND_S
  const least = moved < 0 ? moved : Math.max(0, moved - k.step)
  const go = within(gap, Math.min(least, most), most)
  k.time = go === gap ? k.real : k.time + go
}

function followGround(key: number, k: Kept, day: number): void {
  if (day <= 0) {
    k.ground = k.real
    return
  }
  const most = FERRY_MOST_SPIN * day
  k.ground = within(k.real, k.ground - most * k.step, k.ground + most * k.step)
  k.fast ||= Math.abs(k.pace) > most || Math.abs(k.real - k.ground) > SLIP_MOST * day
  if (!k.fast) {
    return
  }
  k.fade = k.flown ? Math.max(0, k.fade - k.step / FERRY_FADE_S) : 0
  if (k.fade === 0 && Math.abs(k.pace) < most * CALM_AGAIN) {
    shiftPace(key, k.real - k.ground)
    k.ground = k.real
    k.fast = false
    k.fade = 1
    k.away = true
    k.back.clear()
  }
}

/* After a time without a draw all is where the globe has it by now, and what it did unseen is no pace. `ran` is how far the stations' clock came in it. */
function catchUp(key: number, k: Kept, ran: number): void {
  if (!Number.isNaN(k.pace)) {
    shiftPace(key, k.real - k.ground - k.pace * ran)
  }
  k.time = k.real
  k.ground = k.real
}

/* Looks at a home once a draw. `day` is the seconds of its globe's turn, 0 for none. How long it went unseen is read from the real clock: the stations' stands under reduced motion, and makes short steps after a long gap. */
export function calmOf(key: number, { clock, time, wall }: HomeClocks, day: number): Calm {
  let k = kept.get(key)
  if (k === undefined || clock < k.clock) {
    k = { time, run: 1, ground: time, clock, wall, real: time, pace: Number.NaN, step: 0, stood: false, fast: false, fade: 1, flown: false, away: false, back: new Map() }
    kept.delete(key)
    kept.set(key, k)
    if (kept.size > HOMES_KEPT) {
      kept.delete(kept.keys().next().value as number)
    }
    return k
  }
  const moved = time - k.real
  const ran = clock - k.clock
  const gone = wall - k.wall
  k.stood = ran === 0
  k.step = k.stood ? (moved === 0 ? 0 : gone) : ran
  k.clock = clock
  k.wall = wall
  k.real = time
  if (k.step > 0 && gone >= UNSEEN_S) {
    catchUp(key, k, ran)
  } else if (k.step > 0) {
    const pace = moved / k.step
    k.pace = Number.isNaN(k.pace) ? pace : k.pace + (pace - k.pace) * (1 - Math.exp(-k.step / PACE_WATCH_S))
    rideRing(k, moved)
    followGround(key, k, day)
  }
  return k
}

/* How far ferry `id` of a home is there, 0 to 1. After they were away it comes back while it `rests` at its dock or on the ground; where their clock stands it would never come to either, so at once. */
export function ferryShare(key: number, id: number, rests: boolean): number {
  const k = kept.get(key)
  if (k === undefined || k.fade <= 0) {
    return 0
  }
  let back = k.away ? (k.back.get(id) ?? 0) : 1
  if (back < 1 && (back > 0 || rests || k.stood)) {
    back = Math.min(1, back + k.step / FERRY_FADE_S)
    k.back.set(id, back)
  }
  k.flown ||= back > 0
  return smoothstep(k.fade) * smoothstep(back)
}

import { FATE } from '../config'
import { fateMilestones, fateScale, type Fate } from '../features/fate'
import { CRUNCH_CAP_RATE, CRUNCH_CAP_SCALE, FINALE_RATE } from '../ui/fate'
import { CRAWL_RATE, CRAWL_SIM_S, FREEZE_END } from './finaleTiming'

export const RATE_WINDOW_MS = 3000
const SAMPLE_CAP = 256
const SECONDS_STEP = 5
const MINUTE_S = 60
export const URGENT_SIM_S = 60
const SECOND_STEP_MAX_S = 100
const BISECT_STEPS = 40
const LATCH_RESET_RATIO = 2
const LATCH_RESET_MIN_S = 10

export class RateMeter {
  private readonly wall: number[] = []
  private readonly sim: number[] = []
  private last = 0

  observe(at: number, t: number): void {
    const n = this.wall.length
    if (n > 0 && at <= this.wall[n - 1]) {
      return
    }
    this.wall.push(at)
    this.sim.push(t)
    while (this.wall.length > 1 && (at - this.wall[0] > RATE_WINDOW_MS || this.wall.length > SAMPLE_CAP)) {
      this.wall.shift()
      this.sim.shift()
    }
  }

  rate(): number {
    const n = this.wall.length
    if (n < 2) {
      return this.last
    }
    const seconds = (this.wall[n - 1] - this.wall[0]) / 1000
    const advance = this.sim[n - 1] - this.sim[0]
    if (seconds > 0 && advance > 0) {
      this.last = advance / seconds
    }
    return this.last
  }
}

export function formatWait(wallSeconds: number): string {
  if (wallSeconds < MINUTE_S) {
    return `about ${Math.max(SECONDS_STEP, Math.round(wallSeconds / SECONDS_STEP) * SECONDS_STEP)} s`
  }
  return `about ${Math.max(1, Math.round(wallSeconds / MINUTE_S))} min`
}

interface Stop {
  label: string
  at: number
  urgent: boolean
}

interface Slowdown {
  from: number
  cap: number
}

const capStartMemo = new Map<number, number>()

function at(fate: Fate, kind: string): number | undefined {
  return fateMilestones(fate).find((stone) => stone.kind === kind)?.at
}

function nextStop(fate: Fate, t: number): Stop | null {
  if (fate === 'crunch') {
    const turn = at(fate, 'turnaround')
    const end = at(fate, 'crunch')
    if (turn === undefined || end === undefined) {
      return null
    }
    if (t < turn) {
      return { label: 'Turnaround in', at: turn, urgent: false }
    }
    return t < end ? { label: 'The Crunch in', at: end, urgent: true } : null
  }
  if (fate === 'rip') {
    const tear = at(fate, 'ripGalaxies')
    const end = at(fate, 'rip')
    if (tear === undefined || end === undefined) {
      return null
    }
    if (t < tear) {
      return { label: 'Space tears apart in', at: tear, urgent: true }
    }
    return t < end ? { label: 'The Big Rip in', at: end, urgent: true } : null
  }
  if (fate === 'freeze') {
    return t < FREEZE_END ? { label: 'The last light fades in', at: FREEZE_END, urgent: true } : null
  }
  return null
}

/* The game time at which the crunch's 4x cap starts: the scale first falls under CRUNCH_CAP_SCALE after the turnaround. */
function crunchCapStart(turn: number, end: number): number {
  const known = capStartMemo.get(end)
  if (known !== undefined) {
    return known
  }
  let lo = turn
  let hi = end
  for (let k = 0; k < BISECT_STEPS; k++) {
    const mid = (lo + hi) / 2
    if (fateScale('crunch', mid) < CRUNCH_CAP_SCALE) {
      hi = mid
    } else {
      lo = mid
    }
  }
  capStartMemo.set(end, hi)
  return hi
}

/* The rates the finale itself puts on the sim: the crunch's 4x then its 1/4x crawl, the rip's 1x. */
function slowdowns(fate: Fate): Slowdown[] {
  if (fate === 'crunch') {
    const turn = at(fate, 'turnaround')
    const end = at(fate, 'crunch')
    return turn === undefined || end === undefined ? [] : [{ from: crunchCapStart(turn, end), cap: CRUNCH_CAP_RATE }, { from: end - CRAWL_SIM_S, cap: CRAWL_RATE }]
  }
  const tear = at(fate, 'ripGalaxies')
  return fate === 'rip' && tear !== undefined ? [{ from: tear, cap: FINALE_RATE }] : []
}

/* Wall seconds to game time `to`, walking the stretch from `t` piece by piece at the rate the sim will really run: the measured rate, held under each slowdown still ahead. */
export function wallSecondsTo(fate: Fate, t: number, to: number, rate: number): number {
  const stops = slowdowns(fate)
  let wall = 0
  let from = t
  let cap = Infinity
  for (const stop of stops) {
    if (stop.from <= from) {
      cap = Math.min(cap, stop.cap)
    }
  }
  for (const stop of stops) {
    if (stop.from > from && stop.from < to) {
      wall += (stop.from - from) / Math.min(rate, cap)
      from = stop.from
      cap = Math.min(cap, stop.cap)
    }
  }
  return wall + (to - from) / Math.min(rate, cap)
}

export interface CountdownReading {
  text: string
  urgent: boolean
}

export function formatUrgentWait(wallSeconds: number): string {
  return wallSeconds < SECOND_STEP_MAX_S ? `about ${Math.max(1, Math.round(wallSeconds))} s` : formatWait(wallSeconds)
}

/* The countdown as the page shows it. The estimate is the wall time of the game time still to run, so a slowdown the finale applies is already inside it; the deadline it implies only ever moves earlier, unless the sim really slows far below what was promised (the player's own speed change). */
export class FateCountdown {
  private label = ''
  private deadline = 0

  read(fate: Fate, t: number, rate: number, ended: boolean, now: number): CountdownReading | null {
    const stop = nextStop(fate, t)
    if (ended || stop === null || !(rate > 0) || t < FATE.from) {
      this.label = ''
      return null
    }
    const fresh = now + wallSecondsTo(fate, t, stop.at, rate) * 1000
    if (stop.label !== this.label) {
      this.label = stop.label
      this.deadline = fresh
    } else {
      const left = Math.max(0, this.deadline - now)
      const slower = fresh - this.deadline > Math.max(LATCH_RESET_MIN_S * 1000, LATCH_RESET_RATIO * left)
      this.deadline = slower ? fresh : Math.min(this.deadline, fresh)
    }
    const wait = Math.max(0, this.deadline - now) / 1000
    const urgent = stop.urgent && stop.at - t <= URGENT_SIM_S
    return { text: `${stop.label} ${urgent ? formatUrgentWait(wait) : formatWait(wait)}`, urgent }
  }
}

export function countdownLine(fate: Fate, t: number, rate: number, ended: boolean): string | null {
  const stop = nextStop(fate, t)
  if (ended || stop === null || !(rate > 0) || t < FATE.from) {
    return null
  }
  return `${stop.label} ${formatWait(wallSecondsTo(fate, t, stop.at, rate))}`
}

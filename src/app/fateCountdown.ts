import { FATE } from '../config'
import { fateMilestones, type Fate } from '../features/fate'
import { FREEZE_END } from './finaleTiming'

export const RATE_WINDOW_MS = 3000
const SAMPLE_CAP = 256
const SECONDS_STEP = 5
const MINUTE_S = 60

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
}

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
      return { label: 'Turnaround in', at: turn }
    }
    return t < end ? { label: 'The Crunch in', at: end } : null
  }
  if (fate === 'rip') {
    const tear = at(fate, 'ripGalaxies')
    const end = at(fate, 'rip')
    if (tear === undefined || end === undefined) {
      return null
    }
    if (t < tear) {
      return { label: 'Space tears apart in', at: tear }
    }
    return t < end ? { label: 'The Big Rip in', at: end } : null
  }
  if (fate === 'freeze') {
    return t < FREEZE_END ? { label: 'The last light fades in', at: FREEZE_END } : null
  }
  return null
}

export function countdownLine(fate: Fate, t: number, rate: number, ended: boolean): string | null {
  const stop = nextStop(fate, t)
  if (ended || stop === null || !(rate > 0) || t < FATE.from) {
    return null
  }
  return `${stop.label} ${formatWait((stop.at - t) / rate)}`
}

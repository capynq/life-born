import { GAME_SIM } from '../config'
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, SPEED_LADDER, snapToRung } from '../speedLadder'

export { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, SPEED_LADDER, snapToRung }

export const RESUME_SPEED_MAX = 4

/* A returning player lands at a pace they can follow: a saved fast-forward comes back at the default speed, and a universe saved paused comes back paused (0), never at the slowest rung. */
export function resumeSpeed(saved: number): number {
  if (saved <= 0) {
    return 0
  }
  return saved > RESUME_SPEED_MAX ? DEFAULT_SPEED : snapToRung(saved)
}

export const LAG_RATIO = 0.85
export const LAG_HOLD_MS = 2000

export function speedFromSearch(search: string): number {
  const raw = new URLSearchParams(search).get('speed')
  if (raw === null || raw.trim() === '') {
    return DEFAULT_SPEED
  }
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0 || value > MAX_SPEED) {
    return DEFAULT_SPEED
  }
  return value > 0 ? snapToRung(value) : 0
}

export class SpeedControl {
  private current: number
  private last: number
  private locked = false

  constructor(initial: number) {
    this.current = initial > 0 ? snapToRung(initial) : 0
    this.last = this.current > 0 ? this.current : DEFAULT_SPEED
  }

  get speed(): number {
    return this.current
  }

  get paused(): boolean {
    return this.current === 0
  }

  get effective(): number {
    return this.current > 0 ? this.current : this.last
  }

  get canSlower(): boolean {
    return this.effective > MIN_SPEED
  }

  get canFaster(): boolean {
    return this.effective < MAX_SPEED
  }

  halt(): void {
    if (this.current > 0) {
      this.togglePause()
    }
    this.locked = true
  }

  get isLocked(): boolean {
    return this.locked
  }

  togglePause(): void {
    if (this.locked) {
      return
    }
    if (this.current > 0) {
      this.last = this.current
      this.current = 0
      return
    }
    this.current = this.last
  }

  slower(): void {
    const index = this.rungIndex()
    this.setRate(SPEED_LADDER[Math.max(0, index - 1)])
  }

  faster(): void {
    const index = this.rungIndex()
    this.setRate(SPEED_LADDER[Math.min(SPEED_LADDER.length - 1, index + 1)])
  }

  setRate(value: number): void {
    if (this.locked) {
      return
    }
    const rung = snapToRung(value)
    if (this.current > 0) {
      this.current = rung
    }
    this.last = rung
  }

  reset(): void {
    if (this.locked) {
      return
    }
    if (this.current > 0) {
      this.setRate(DEFAULT_SPEED)
      return
    }
    this.last = DEFAULT_SPEED
  }

  private rungIndex(): number {
    return SPEED_LADDER.indexOf(snapToRung(this.effective))
  }
}

export interface LagReading {
  lagging: boolean
}

/* `scale` is the pace scale on the cosmic rate. Below the cosmic rung the worker is idle between steps and the world clock moves in whole steps, so lag can be judged only when a step is due within the hold window; elsewhere the pace, not the device, sets the rate. */
export class SpeedLag {
  private lagging = false
  private belowSince: number | null = null
  private aboveSince: number | null = null
  private requestedBefore = 0
  private scaleBefore = 1

  update(requested: number, effective: number, nowMs: number, scale = 1): LagReading {
    const wanted = requested * scale
    if (requested <= 0 || wanted * (LAG_HOLD_MS / 1000) < GAME_SIM.dt) {
      this.reset(0, scale)
      return { lagging: false }
    }
    if (requested !== this.requestedBefore || scale !== this.scaleBefore) {
      this.reset(requested, scale)
    }
    if (effective < wanted * LAG_RATIO) {
      this.aboveSince = null
      if (this.belowSince === null) {
        this.belowSince = nowMs
      }
      if (nowMs - this.belowSince >= LAG_HOLD_MS) {
        this.lagging = true
      }
    } else {
      this.belowSince = null
      if (!this.lagging) {
        this.aboveSince = null
      } else {
        if (this.aboveSince === null) {
          this.aboveSince = nowMs
        }
        if (nowMs - this.aboveSince >= LAG_HOLD_MS) {
          this.lagging = false
          this.aboveSince = null
        }
      }
    }
    return { lagging: this.lagging }
  }

  private reset(requested: number, scale: number): void {
    this.requestedBefore = requested
    this.scaleBefore = scale
    this.lagging = false
    this.belowSince = null
    this.aboveSince = null
  }
}

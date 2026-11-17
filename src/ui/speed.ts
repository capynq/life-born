export const SPEED_LADDER: readonly number[] = [0.25, 0.5, 1, 2, 4, 8, 12, 16, 20]
export const MIN_SPEED = SPEED_LADDER[0]
export const MAX_SPEED = SPEED_LADDER[SPEED_LADDER.length - 1]
export const DEFAULT_SPEED = 1
export const LAG_RATIO = 0.85
export const LAG_HOLD_MS = 2000

/* Distance ties go to the slower rung: strict comparison keeps the first (lowest) match. */
export function snapToRung(value: number): number {
  let best = SPEED_LADDER[0]
  for (const rung of SPEED_LADDER) {
    if (Math.abs(rung - value) < Math.abs(best - value)) {
      best = rung
    }
  }
  return best
}

export function speedFromSearch(search: string): number {
  const raw = new URLSearchParams(search).get('speed')
  if (raw === null || raw.trim() === '') {
    return DEFAULT_SPEED
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    return DEFAULT_SPEED
  }
  return value > 0 ? snapToRung(value) : 0
}

export class SpeedControl {
  private current: number
  private last: number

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

  togglePause(): void {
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

  private rungIndex(): number {
    return SPEED_LADDER.indexOf(snapToRung(this.effective))
  }

  private setRate(next: number): void {
    this.current = next
    this.last = next
  }
}

export interface LagReading {
  lagging: boolean
}

export class SpeedLag {
  private lagging = false
  private belowSince: number | null = null
  private aboveSince: number | null = null
  private requestedBefore = 0

  update(requested: number, effective: number, nowMs: number): LagReading {
    if (requested <= 0) {
      this.reset(0)
      return { lagging: false }
    }
    if (requested !== this.requestedBefore) {
      this.reset(requested)
    }
    if (effective < requested * LAG_RATIO) {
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

  private reset(requested: number): void {
    this.requestedBefore = requested
    this.lagging = false
    this.belowSince = null
    this.aboveSince = null
  }
}

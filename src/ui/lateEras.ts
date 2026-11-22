import { gameSecondsOfYears } from '../systems/star'
import type { LateBeatsState } from './lateBeats'

export const SIM_MINUTE_S = 60
export const BIRTH_WINDOW_S = gameSecondsOfYears(1e9)
export const PEAK_RATIO = 0.85
export const PEAK_RISE = 1.02
export const PEAK_HOLD_S = 2 * SIM_MINUTE_S
export const WANING_RATIO = 0.5
export const WANING_HOLD_S = 5 * SIM_MINUTE_S
export const DIM_RATIO = 0.2
export const DIM_HOLD_S = 10 * SIM_MINUTE_S
export const HALF_DEAD_MIN_BORN = 200

export const LATE_RANK = { peak: 4, waning: 5, dim: 6 } as const

export const LATE_PINS: ReadonlySet<string> = new Set(['eraPeak', 'eraWaning', 'eraDim', 'halfDead', 'lastStar', 'halfWorlds', 'lastWorld'])

export interface LateChange {
  rank: number
  at: number
}

export interface LateErasState {
  rank: number
  peak: number
  peakTime: number
  reference: number
  riseTime: number
  halfSince: number | null
  tenthSince: number | null
}

interface Hold {
  since: number | null
}

function holdFor(hold: Hold, t: number, holds: boolean, need: number): boolean {
  if (!holds) {
    hold.since = null
    return false
  }
  if (hold.since === null) {
    hold.since = t
  }
  return t - hold.since >= need
}

/* Star birth after the worlds era. The running peak is the highest rate so far, and the PEAK era also needs the
   curve to have stopped rising: a rise of more than PEAK_RISE over the last reference resets the clock, so a curve
   that is still climbing never reads as peaked. */
export class LateEras {
  private rank = 0
  private peak = 0
  private peakTime = 0
  private reference = 0
  private riseTime = 0
  private readonly half: Hold = { since: null }
  private readonly tenth: Hold = { since: null }

  constructor(state?: LateErasState) {
    if (state !== undefined) {
      this.rank = state.rank
      this.peak = state.peak
      this.peakTime = state.peakTime
      this.reference = state.reference
      this.riseTime = state.riseTime
      this.half.since = state.halfSince
      this.tenth.since = state.tenthSince
    }
  }

  get currentRank(): number {
    return this.rank
  }

  get peakRate(): number {
    return this.peak
  }

  get peakAt(): number {
    return this.peakTime
  }

  exportState(): LateErasState {
    return {
      rank: this.rank,
      peak: this.peak,
      peakTime: this.peakTime,
      reference: this.reference,
      riseTime: this.riseTime,
      halfSince: this.half.since,
      tenthSince: this.tenth.since,
    }
  }

  observe(t: number, rate: number): LateChange | null {
    if (rate > 0 && rate > this.peak) {
      this.peak = rate
      this.peakTime = t
    }
    if (rate > 0 && rate > this.reference * PEAK_RISE) {
      this.reference = rate
      this.riseTime = t
    }
    if (this.peak <= 0) {
      return null
    }
    const ratio = rate / this.peak
    const plateauHeld = ratio >= PEAK_RATIO && t - this.riseTime >= PEAK_HOLD_S
    const halfHeld = holdFor(this.half, t, ratio < WANING_RATIO, WANING_HOLD_S)
    const tenthHeld = holdFor(this.tenth, t, ratio < DIM_RATIO, DIM_HOLD_S)
    let reached = this.rank
    let onset = this.peakTime
    if (tenthHeld) {
      reached = LATE_RANK.dim
      onset = this.tenth.since ?? t
    } else if (halfHeld) {
      reached = LATE_RANK.waning
      onset = this.half.since ?? t
    } else if (plateauHeld) {
      reached = LATE_RANK.peak
    }
    if (reached <= this.rank) {
      return null
    }
    this.rank = reached
    return { rank: reached, at: onset }
  }
}

export interface LateStoryState {
  beats?: LateBeatsState
  eras: LateErasState
  births: number
  deaths: number
  halfDeadSaid: boolean
  worldSeen: boolean
  light: number
  lightAtWaning: number | null
  lastTime: number | null
}

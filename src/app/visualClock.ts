import { GAME_SIM } from '../config'
import { YEARS_PER_GAME_SECOND } from '../systems/star'

export const DECOR_TURN_S = 60
export const CARRY_MS = 400
const TAU = Math.PI * 2
const MAX_STEP_MS = 100
const CUT_WAIT_MS = 1000

export interface PacedFrame {
  worldYear?: number
  paceScale?: number
  speed?: number
}

export function isSlow(frame: PacedFrame | null): boolean {
  return frame !== null && (frame.paceScale ?? 1) < 1
}

/* The world clock in game-s, for what the page shows as a date. At the cosmic rung it is the epoch clock itself, so nothing moves; below it, the world-year, which keeps counting between sim steps. */
export function worldSecondsOf(frame: (PacedFrame & { epochTime: number }) | null): number {
  if (frame === null) {
    return 0
  }
  return isSlow(frame) && frame.worldYear !== undefined ? frame.worldYear / YEARS_PER_GAME_SECOND : frame.epochTime
}

/* The visual clock V. At the cosmic rate it passes the played-back epoch time through untouched. Below it, orbits follow the world-year, and between two moves of that clock V adds the commanded rate times the wall time, never more than one step, so V is continuous even where the world clock moves only at steps (no civ loop yet); a lag between the two clocks at the moment the rung changes decays over CARRY_MS instead of jumping. The decorative spin is a wall-clock turn that fades in as the rung slows, so a planet at a slow rung still turns gently while its orbit stays true; it holds while paused. */
export class VisualClock {
  spin = 0
  /* The world year of the last step, as the HUD dates it: the civ loop's year plus `ahead`, at every rung and with no carry. At pace scale 1 the loop can be part of a step past the epoch clock V follows (a save that comes back paused). */
  years = 0
  private slow = false
  private offset = 0
  private out = Number.NaN
  private lastAt = Number.NaN
  private rawSeen = Number.NaN
  private ahead = 0
  private cutUntil = -1

  /* The next change into the slow rungs, if it comes within CUT_WAIT_MS of `at`, takes no carry: V goes straight to the world clock (LB-129's one automatic slow-down, whose ten held years the carry of a lag of about one game-s would otherwise eat). Any carry still running ends now. */
  cut(at: number): void {
    this.cutUntil = at + CUT_WAIT_MS
    this.offset = 0
  }

  step(frame: (PacedFrame & { epochTime: number }) | null, played: number, at: number, still = false): number {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(MAX_STEP_MS, Math.max(0, at - this.lastAt))
    this.lastAt = at
    const slow = isSlow(frame)
    const worldClock = slow && frame !== null && frame.worldYear !== undefined ? frame.worldYear / YEARS_PER_GAME_SECOND : null
    if (worldClock === null || worldClock !== this.rawSeen) {
      this.rawSeen = worldClock ?? Number.NaN
      this.ahead = 0
    } else if (frame !== null) {
      this.ahead = Math.min(GAME_SIM.dt, this.ahead + (((frame.speed ?? 0) * (frame.paceScale ?? 1)) * dt) / 1000)
    }
    const raw = worldClock === null ? played : worldClock + this.ahead
    this.years = frame?.worldYear === undefined ? raw * YEARS_PER_GAME_SECOND : frame.worldYear + this.ahead * YEARS_PER_GAME_SECOND
    if (this.offset !== 0) {
      this.offset *= Math.exp(-dt / CARRY_MS)
      if (Math.abs(this.offset) < 1e-9) {
        this.offset = 0
      }
    }
    if (slow !== this.slow) {
      const cut = slow && at <= this.cutUntil
      this.offset = Number.isNaN(this.out) || cut ? 0 : this.out - raw
      this.cutUntil = cut ? -1 : this.cutUntil
      this.slow = slow
    }
    if (slow && !still && frame !== null && (frame.speed ?? 0) > 0) {
      const fade = 1 - (frame.paceScale ?? 1)
      this.spin = (this.spin + ((TAU / DECOR_TURN_S) * fade * dt) / 1000) % TAU
    }
    this.out = raw + this.offset
    return this.out
  }
}

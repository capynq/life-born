import { YEARS_PER_GAME_SECOND } from '../systems/star'

export const DECOR_TURN_S = 60
export const CARRY_MS = 400
const TAU = Math.PI * 2
const MAX_STEP_MS = 100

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

/* The visual clock V. At the cosmic rung it passes the played-back epoch time through untouched. Below it, orbits follow the world-year (true, and frozen only as far as the world clock is), so V is continuous between steps; a lag between the two clocks at the moment the rung changes decays over CARRY_MS instead of jumping. The decorative spin is a wall-clock turn that fades in as the rung slows, so a planet at a slow rung still turns gently while its orbit stays true; it holds while paused. */
export class VisualClock {
  spin = 0
  private slow = false
  private offset = 0
  private out = Number.NaN
  private lastAt = Number.NaN

  step(frame: (PacedFrame & { epochTime: number }) | null, played: number, at: number, still = false): number {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(MAX_STEP_MS, Math.max(0, at - this.lastAt))
    this.lastAt = at
    const slow = isSlow(frame)
    const raw = slow && frame !== null && frame.worldYear !== undefined ? frame.worldYear / YEARS_PER_GAME_SECOND : played
    if (this.offset !== 0) {
      this.offset *= Math.exp(-dt / CARRY_MS)
      if (Math.abs(this.offset) < 1e-9) {
        this.offset = 0
      }
    }
    if (slow !== this.slow) {
      this.offset = Number.isNaN(this.out) ? 0 : this.out - raw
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

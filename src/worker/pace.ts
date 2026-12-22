import { MAX_SPEED } from '../speedLadder'
import { YEARS_PER_GAME_SECOND } from '../systems/star'

export type Rung = 'cosmic' | 'galaxy' | 'system' | 'world'

export const MIN_SCALE = 1e-8
export const MAX_SCALE = 1
export const EASE_MS_PER_DECADE = 400
export const EASE_MAX_MS = 3000
const SLICES = 16
export const COMMAND_LOG_KEEP = 1024

export function clampSpeed(speed: number): number {
  return Math.min(MAX_SPEED, Math.max(0, speed))
}

export function scaleForYearsPerSecond(years: number): number {
  return years / YEARS_PER_GAME_SECOND
}

/* The scale on today's 1x (1 game-s per s = 2.78 Myr/s) of each rung, as years per second at 1x: cosmic 2.78 Myr, a galaxy with spreading civilisations 100 kyr, a system with a civilisation 1 kyr, a civilisation world 1 yr. The speed ladder multiplies it. */
export const RUNG_SCALE: Readonly<Record<Rung, number>> = {
  cosmic: MAX_SCALE,
  galaxy: scaleForYearsPerSecond(100_000),
  system: scaleForYearsPerSecond(1_000),
  world: scaleForYearsPerSecond(1),
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return MAX_SCALE
  }
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

/* The worker's own easing of the pace scale: smoothstep in log space, about 0.4 s per decade and never longer than 3 s, up and down alike. It runs on the real time the host is given, and the host integrates the eased rate into its accumulator, so easing changes wall-clock pacing only. */
export class PaceEase {
  private from = MAX_SCALE
  private to = MAX_SCALE
  private elapsed = 0
  private duration = 0

  get scale(): number {
    return this.at(this.elapsed)
  }

  get goal(): number {
    return this.to
  }

  get easing(): boolean {
    return this.elapsed < this.duration
  }

  retarget(target: number): void {
    const next = clampScale(target)
    if (next === this.to) {
      return
    }
    this.from = this.scale
    this.to = next
    this.elapsed = 0
    const decades = Math.abs(Math.log10(next / this.from))
    this.duration = Math.min(EASE_MAX_MS, EASE_MS_PER_DECADE * decades)
  }

  /* The ask ceiling lifted (LB-9): the ease starts again from the ceiling's scale toward the goal it kept. */
  restartFrom(scale: number): void {
    this.from = clampScale(scale)
    this.elapsed = 0
    this.duration = Math.min(EASE_MAX_MS, EASE_MS_PER_DECADE * Math.abs(Math.log10(this.to / this.from)))
  }

  /* The goal is in force at once: the host calls this while the clock is at rest, where there is nothing to ease, and for a `setPace` that asks for it. */
  settle(): void {
    this.elapsed = this.duration
  }

  /* Moves the ease on by `ms` of real time and returns the mean scale over that span. */
  advance(ms: number): number {
    if (ms <= 0) {
      return this.scale
    }
    if (this.elapsed >= this.duration) {
      return this.to
    }
    const span = Math.min(ms, this.duration - this.elapsed)
    const width = span / SLICES
    let sum = 0
    for (let i = 0; i < SLICES; i++) {
      sum += this.at(this.elapsed + (i + 0.5) * width)
    }
    this.elapsed += span
    return (sum * width + (ms - span) * this.to) / ms
  }

  private at(elapsed: number): number {
    if (elapsed >= this.duration) {
      return this.to
    }
    const u = elapsed / this.duration
    const k = u * u * (3 - 2 * u)
    const logFrom = Math.log(this.from)
    return Math.exp(logFrom + k * (Math.log(this.to) - logFrom))
  }
}

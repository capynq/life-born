export const SINGULARITY_REACH_ART = 20
export const GATHER_MS = 350
export const TOOLTIP_QUIET_MS = 3000
export const IDLE_RING_PERIOD = 3
export const HOVER_RING_PERIOD = 1.5
export const HOVER_EASE_MS = 400
export const SINGULARITY_RING_COUNT = 2
export const SINGULARITY_RING_MIN = 4
export const SINGULARITY_RING_MAX = 16
export const SINGULARITY_RING_PEAK = 0.8
export const SINGULARITY_TIGHTEN = 0.12
export const SINGULARITY_HOVER_GLOW = 0.25
export const REDUCED_RING_SLOWDOWN = 4
const STEP_CAP_S = 0.1

export interface SingularityRing {
  radius: number
  density: number
}

export interface SingularityLook {
  gather: number
  hover: number
  ringPeriod: number
  rings: SingularityRing[]
}

export function clamp01(p: number): number {
  return Math.min(1, Math.max(0, p))
}

export function easeOutCubic(p: number): number {
  const q = 1 - clamp01(p)
  return 1 - q * q * q
}

export function smoothstep(lo: number, hi: number, x: number): number {
  const p = clamp01((x - lo) / (hi - lo))
  return p * p * (3 - 2 * p)
}

export function singularityRingLevel(p: number): number {
  return smoothstep(0, 0.2, p) * (1 - smoothstep(0.55, 0.9, p))
}

export function singularityRingRadius(p: number, hover: number, reduced: boolean): number {
  const tighten = reduced ? 0 : SINGULARITY_TIGHTEN
  const outer = SINGULARITY_RING_MAX * (1 - tighten * hover)
  return SINGULARITY_RING_MIN + (outer - SINGULARITY_RING_MIN) * easeOutCubic(p)
}

export function singularityRings(phase: number, hover: number, reduced: boolean): SingularityRing[] {
  const count = reduced ? 1 : SINGULARITY_RING_COUNT
  const rings: SingularityRing[] = []
  for (let k = 0; k < count; k++) {
    const p = (phase + k / count) % 1
    rings.push({
      radius: singularityRingRadius(p, hover, reduced),
      density: SINGULARITY_RING_PEAK * singularityRingLevel(p),
    })
  }
  return rings
}

export class BangFx {
  private gatherSince: number | null = null
  private bangAt: number | null = null
  private singularityAt: number | null = null
  private hoverLevel = 0
  private ringPeriodNow = IDLE_RING_PERIOD
  private ringPhase = 0

  constructor(private reducedMotion: boolean) {}

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on
  }

  press(at: number): boolean {
    if (this.gatherSince !== null || this.bangAt !== null) {
      return false
    }
    this.gatherSince = at
    return true
  }

  poll(at: number): boolean {
    if (this.gatherSince === null || at - this.gatherSince < GATHER_MS) {
      return false
    }
    this.gatherSince = null
    return true
  }

  bang(at: number): void {
    this.gatherSince = null
    this.bangAt = at
  }

  tooltipQuiet(at: number): boolean {
    return this.bangAt !== null && at - this.bangAt < TOOLTIP_QUIET_MS
  }

  gatherProgress(at: number): number {
    return this.gatherSince === null ? 0 : clamp01((at - this.gatherSince) / GATHER_MS)
  }

  singularity(at: number, hovered: boolean): SingularityLook {
    this.stepSingularity(at, hovered)
    return {
      gather: this.gatherProgress(at),
      hover: this.hoverLevel,
      ringPeriod: this.ringPeriodNow,
      rings: singularityRings(this.ringPhase, this.hoverLevel, this.reducedMotion),
    }
  }

  private stepSingularity(at: number, hovered: boolean): void {
    const dt = this.singularityAt === null ? 0 : Math.min(STEP_CAP_S, Math.max(0, (at - this.singularityAt) / 1000))
    this.singularityAt = at
    const k = 1 - Math.exp(-dt / (HOVER_EASE_MS / 1000))
    this.hoverLevel += ((hovered ? 1 : 0) - this.hoverLevel) * k
    const base = hovered ? HOVER_RING_PERIOD : IDLE_RING_PERIOD
    const target = this.reducedMotion ? base * REDUCED_RING_SLOWDOWN : base
    this.ringPeriodNow += (target - this.ringPeriodNow) * k
    this.ringPhase = (this.ringPhase + dt / this.ringPeriodNow) % 1
  }
}

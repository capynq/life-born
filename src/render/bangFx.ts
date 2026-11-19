export const SINGULARITY_REACH_ART = 20
export const GATHER_MS = 350
export const GLOW_FRACTION = 0.35
export const GLOW_MS = 1800
export const RING_COUNT = 3
export const RING_STAGGER_MS = 250
export const RING_MS = 3000
export const RING_MAX_FRACTION = 0.5
export const RING_THICKNESS_START = 2
export const RING_THICKNESS_END = 1
export const DOLLY_ZOOM = 1.6
export const DOLLY_MS = 4000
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

export interface GlowLook {
  radius: number
  strength: number
}

export interface RingLook {
  radius: number
  thickness: number
  density: number
}

export interface BangLook {
  glow: GlowLook | null
  rings: RingLook[]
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
  private dollying = false
  private singularityAt: number | null = null
  private hoverLevel = 0
  private ringPeriodNow = IDLE_RING_PERIOD
  private ringPhase = 0
  private cosmos = false

  constructor(private reducedMotion: boolean) {}

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on
  }

  setCosmos(on: boolean): void {
    this.cosmos = on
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
    this.dollying = !this.reducedMotion && !this.cosmos
  }

  cancelDolly(): void {
    this.dollying = false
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

  zoomFor(at: number, fitZoom: number): number | null {
    if (!this.dollying || this.bangAt === null) {
      return null
    }
    const p = (at - this.bangAt) / DOLLY_MS
    if (p >= 1) {
      this.dollying = false
      return null
    }
    return fitZoom * (1 + (DOLLY_ZOOM - 1) * (1 - easeOutCubic(p)))
  }

  look(at: number, shortAxis: number): BangLook | null {
    if (this.bangAt === null || this.cosmos) {
      return null
    }
    const age = at - this.bangAt
    const glow = this.glowAt(age, shortAxis)
    const rings = this.ringsAt(age, shortAxis)
    return glow === null && rings.length === 0 ? null : { glow, rings }
  }

  private glowAt(age: number, shortAxis: number): GlowLook | null {
    if (age < 0 || age >= GLOW_MS) {
      return null
    }
    const p = age / GLOW_MS
    const scale = this.reducedMotion ? 0.5 : 1
    return { radius: GLOW_FRACTION * shortAxis * easeOutCubic(p), strength: scale * (1 - p) }
  }

  private ringsAt(age: number, shortAxis: number): RingLook[] {
    const rings: RingLook[] = []
    const count = this.reducedMotion ? 1 : RING_COUNT
    for (let k = 0; k < count; k++) {
      const local = age - k * RING_STAGGER_MS
      if (local < 0 || local >= RING_MS) {
        continue
      }
      const p = local / RING_MS
      rings.push({
        radius: RING_MAX_FRACTION * shortAxis * easeOutCubic(p),
        thickness: RING_THICKNESS_START + (RING_THICKNESS_END - RING_THICKNESS_START) * p,
        density: 1 - 0.6 * p,
      })
    }
    return rings
  }
}

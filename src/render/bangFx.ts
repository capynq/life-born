export const SINGULARITY_REACH_ART = 20
export const TOOLTIP_QUIET_MS = 3000

export function clamp01(p: number): number {
  return Math.min(1, Math.max(0, p))
}

export function smoothstep(lo: number, hi: number, x: number): number {
  const p = clamp01((x - lo) / (hi - lo))
  return p * p * (3 - 2 * p)
}

/* The press: the sky is drawn in, a beat of dark, then the bang is asked for once, when the plasma's patterns are `ready`. The dark stays until the bang has come back from the worker. */
export class BangFx {
  private pressedAt: number | null = null
  private bangAt: number | null = null
  private asked = false

  constructor(private readonly gatherMs: number, private readonly darkMs: number, private readonly ready: () => boolean = () => true) {}

  get pressed(): boolean {
    return this.pressedAt !== null
  }

  /* Pressed, or banged already. */
  get called(): boolean {
    return this.pressedAt !== null || this.bangAt !== null
  }

  press(at: number): boolean {
    if (this.pressedAt !== null || this.bangAt !== null) {
      return false
    }
    this.pressedAt = at
    return true
  }

  poll(at: number): boolean {
    if (this.pressedAt === null || this.asked || at - this.pressedAt < this.gatherMs + this.darkMs || !this.ready()) {
      return false
    }
    this.asked = true
    return true
  }

  bang(at: number): void {
    this.pressedAt = null
    this.bangAt = at
  }

  tooltipQuiet(at: number): boolean {
    return this.bangAt !== null && at - this.bangAt < TOOLTIP_QUIET_MS
  }

  /* 0 waiting, 1 all drawn in. */
  gathered(at: number): number {
    return this.pressedAt === null ? 0 : clamp01((at - this.pressedAt) / this.gatherMs)
  }
}

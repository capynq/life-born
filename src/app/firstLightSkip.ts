import { MAX_SPEED } from '../speedLadder'

export const FIRST_LIGHT_SIM_S = 67
export const SKIP_RATE = Math.min(16, MAX_SPEED)

export interface SkipPort {
  speed(): number
  rate(): number
  setRate(rate: number): void
}

export interface SkipView {
  visible: boolean
  skipping: boolean
  eta: string
}

interface SkipRun {
  prev: number
  set: number
}

export const ETA_ANY_MOMENT = 'First light any moment now'

export function firstLightEta(t: number, rate: number): string {
  const remain = FIRST_LIGHT_SIM_S - t
  if (!(rate > 0) || !(remain > 0)) {
    return ETA_ANY_MOMENT
  }
  const seconds = remain / rate
  if (seconds > 45) {
    return 'First light in about a minute'
  }
  if (seconds >= 15) {
    return 'First light in under a minute'
  }
  return ETA_ANY_MOMENT
}

export class FirstLightSkip {
  private run: SkipRun | null = null

  constructor(private readonly port: SkipPort) {}

  get skipping(): boolean {
    return this.run !== null
  }

  get restingRate(): number | null {
    return this.run?.prev ?? null
  }

  begin(): boolean {
    if (this.run !== null || this.port.speed() <= 0 || this.port.rate() >= SKIP_RATE) {
      return false
    }
    const prev = this.port.rate()
    this.port.setRate(SKIP_RATE)
    if (this.port.speed() !== SKIP_RATE) {
      return false
    }
    this.run = { prev, set: SKIP_RATE }
    return true
  }

  step(darkAges: boolean, t: number | null): SkipView {
    if (this.run !== null) {
      if (this.port.speed() !== this.run.set) {
        this.run = null
      } else if (!darkAges) {
        this.port.setRate(this.run.prev)
        this.run = null
      }
    }
    const offered = this.port.speed() > 0 && this.port.rate() < SKIP_RATE
    return {
      visible: darkAges && t !== null && (this.run !== null || offered),
      skipping: this.run !== null,
      eta: t === null ? '' : firstLightEta(t, this.port.rate()),
    }
  }
}

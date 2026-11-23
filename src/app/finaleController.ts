import type { Fate } from '../features/fate'
import type { StreakLook, StreakStats } from '../render/finaleLook'
import type { FrameData } from '../worker/protocol'
import type { FateClock } from '../ui/fateClock'
import { FateCountdown, RateMeter } from './fateCountdown'
import { FINALE_IDLE_S, crawlCap, finaleStart, grade, inFinale, streaksOn, type FinaleGrade, type Rgb } from './finaleTiming'

export interface FinalePort {
  rate(): number
  setRate(rate: number): void
  halt(): void
  biggestGalaxy(): number | null
  rideTo(uid: number): void
  following(): boolean
  lastTouchAt(): number
}

export interface FinaleReadout {
  fate: Fate
  t: number
  active: boolean
  framed: boolean
  ended: boolean
  halted: boolean
  glow: number
  mult: Rgb | null
  rate: number
  restore: number
  streaks: StreakStats | null
}

export interface FinaleStep {
  at: number
  realTime: number
  t: number
  ended: boolean
}

export class FinaleController {
  readonly meter = new RateMeter()
  private readonly countdown = new FateCountdown()
  private t = 0
  private framed = false
  private halted = false
  private active = false
  private ended = false
  private restore: number | null = null
  private streaks: StreakStats | null = null

  constructor(
    private readonly fate: Fate,
    private readonly port: FinalePort,
    private readonly clock: FateClock,
  ) {}

  get busy(): boolean {
    return this.active
  }

  get restoreRate(): number {
    return this.restore ?? this.port.rate()
  }

  remember(rate: number): void {
    if (this.restore === null && rate > 0) {
      this.restore = rate
    }
  }

  step(s: FinaleStep): void {
    this.t = s.t
    this.ended = s.ended
    this.meter.observe(s.at, s.t)
    this.active = !s.ended && inFinale(this.fate, s.t)
    this.clock.show(this.countdown.read(this.fate, s.t, this.meter.rate(), s.ended, s.at))
    if (s.ended) {
      if (!this.halted) {
        this.remember(this.port.rate())
        this.port.halt()
        this.halted = true
      }
      return
    }
    const start = finaleStart(this.fate)
    if (start !== null && s.t >= start && !this.framed) {
      this.frame(s.realTime)
    }
    const cap = crawlCap(this.fate, s.t)
    if (cap !== null && this.port.rate() > cap) {
      this.remember(this.port.rate())
      this.port.setRate(cap)
    }
  }

  look(): FinaleGrade | null {
    return grade(this.fate, this.t)
  }

  noteStreaks(stats: StreakStats | null): void {
    this.streaks = stats
  }

  readout(): FinaleReadout {
    const g = grade(this.fate, this.t)
    return { fate: this.fate, t: this.t, active: this.active, framed: this.framed, ended: this.ended, halted: this.halted, glow: g?.glow ?? 1, mult: g?.mult ?? null, rate: this.meter.rate(), restore: this.restoreRate, streaks: this.streaks }
  }

  streakLook(frame: Pick<FrameData, 'hubble' | 'vx' | 'vy'> | null): StreakLook | undefined {
    if (frame === null || !streaksOn(this.fate, this.t, this.ended)) {
      return undefined
    }
    return { level: 1, rate: this.meter.rate(), hubble: frame.hubble, vx: frame.vx, vy: frame.vy }
  }

  twinkle(realTime: number): number | undefined {
    return this.ended ? realTime : undefined
  }

  private frame(realTime: number): void {
    this.framed = true
    this.remember(this.port.rate())
    if (this.port.following() || realTime - this.port.lastTouchAt() < FINALE_IDLE_S) {
      return
    }
    const uid = this.port.biggestGalaxy()
    if (uid !== null) {
      this.port.rideTo(uid)
    }
  }
}

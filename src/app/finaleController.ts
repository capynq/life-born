import type { Fate } from '../features/fate'
import type { StreakLook, StreakStats } from '../render/finaleLook'
import type { FrameData } from '../worker/protocol'
import type { FateClock } from '../ui/fateClock'
import type { FinaleFlash } from '../ui/finaleFlash'
import type { FramingGuide } from '../render/framing'
import { FinaleGuide } from './finaleGuide'
import type { RipFrame } from './ripFrame'
import { FateCountdown, RateMeter } from './fateCountdown'
import { CRUNCH_STREAK_LEVEL, ENDED_STAGE, FATE_STAGE, FINALE_IDLE_S, crawlCap, finaleStart, grade, inFinale, streaksOn, whiteAt, RIP_RIDE_S, type FinaleGrade, type Rgb } from './finaleTiming'

export interface FinalePort {
  rate(): number
  setRate(rate: number): void
  halt(): void
  biggestGalaxy(): number | null
  /* The galaxy's members latched now, framed where they are drawn from then on. */
  ripFrame(uid: number): RipFrame | null
  rideTo(uid: number): void
  setGuide(guide: FramingGuide | null): void
  cancelMotion(): void
  following(): boolean
  framingAuto(): boolean
  lastInputAt(): number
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
  veiled: boolean
  /* True below the cosmic rung: the countdown then runs on the player's speed as if at the cosmic rate. */
  slow?: boolean
  /* The box side this tick, 0 when the box is off: the guide keeps its pose on the image of the box that the camera was wrapped to. */
  period?: number
}

export class FinaleController {
  readonly meter = new RateMeter()
  private readonly countdown = new FateCountdown()
  private t = 0
  private period = 0
  private framed = false
  private halted = false
  private active = false
  private ended = false
  private restore: number | null = null
  private handover = false
  private torn: RipFrame | null = null
  private streaks: StreakStats | null = null

  constructor(
    private readonly fate: Fate,
    private readonly port: FinalePort,
    private readonly clock: FateClock,
    private readonly flash?: FinaleFlash,
  ) {}

  get busy(): boolean {
    return this.active
  }

  /* The HUD's last era of a fate: from the start of its finale on, then the end. */
  get stage(): string | undefined {
    if (this.ended) {
      return this.fate === 'lambda' ? undefined : ENDED_STAGE
    }
    const from = finaleStart(this.fate)
    return this.fate !== 'lambda' && from !== null && this.t >= from ? FATE_STAGE[this.fate] : undefined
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
    this.period = s.period ?? 0
    this.ended = s.ended
    this.meter.observe(s.at, s.t)
    this.active = !s.ended && inFinale(this.fate, s.t)
    this.clock.show(this.countdown.read(this.fate, s.t, s.slow === true ? this.port.rate() : this.meter.rate(), s.ended, s.at))
    this.flash?.set(s.ended && !s.veiled ? 0 : whiteAt(this.fate, s.t))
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
    this.hand(s.t)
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
    const crunch = this.fate === 'crunch'
    return { level: crunch ? CRUNCH_STREAK_LEVEL : 1, rate: crunch ? Math.max(1, this.meter.rate()) : this.meter.rate(), hubble: frame.hubble, vx: frame.vx, vy: frame.vy }
  }

  twinkle(realTime: number): number | undefined {
    return this.ended ? realTime : undefined
  }

  /* The finale takes over a camera that is on the default framing, or whose player has done nothing for FINALE_IDLE_S. */
  private frame(realTime: number): void {
    this.framed = true
    this.remember(this.port.rate())
    const onDefault = this.port.framingAuto()
    if (this.port.following() || (!onDefault && realTime - this.port.lastInputAt() < FINALE_IDLE_S)) {
      return
    }
    const uid = this.port.biggestGalaxy()
    if (uid !== null && this.fate !== 'crunch') {
      this.port.rideTo(uid)
    }
    if (this.fate === 'crunch') {
      this.guide()
    } else if (this.fate === 'rip') {
      this.handover = true
      this.torn = uid === null ? null : this.port.ripFrame(uid)
    }
  }

  private guide(): void {
    const guide = new FinaleGuide(this.fate, this.torn)
    this.port.setGuide((current) => guide.pose(this.t, current, this.period))
  }

  /* The rip's ride flies to the biggest galaxy at galaxy zoom; once it has had its few seconds the camera leaves the ride for the frame of the members latched at the start (RipFrame), which keeps the torn stars in view. */
  private hand(t: number): void {
    const from = finaleStart(this.fate)
    if (this.handover && from !== null && t >= from + RIP_RIDE_S) {
      this.handover = false
      this.port.cancelMotion()
      this.guide()
    }
  }
}

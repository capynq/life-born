import { STEP_TEXT } from './tips.constants'

export interface KeyValueStorage {
  get(key: string): string | null
  set(key: string, value: string): void
}

export type OnboardingSignal =
  | 'bang'
  | 'panned'
  | 'zoomed'
  | 'speedChanged'
  | 'firstStar'
  | 'darkMatterToggled'
  | 'selected'
  | 'tick'

interface Step {
  hint: string
  completes: readonly OnboardingSignal[]
  needsFirstStar: boolean
}

export interface HintLine {
  text: string
  prompt: boolean
}

export const ONBOARDING_KEY = 'lifeborn.onboarding'
const DONE = 'done'
const AUTO_ADVANCE_MS = 20000
const HOLD_AFTER_BANG_MS = 4000

const STEPS: readonly Step[] = [
  {
    hint: STEP_TEXT.look,
    completes: ['panned', 'zoomed'],
    needsFirstStar: false,
  },
  {
    hint: STEP_TEXT.star,
    completes: ['selected'],
    needsFirstStar: true,
  },
  {
    hint: STEP_TEXT.speed,
    completes: ['speedChanged'],
    needsFirstStar: false,
  },
  {
    hint: STEP_TEXT.darkMatter,
    completes: ['darkMatterToggled'],
    needsFirstStar: false,
  },
]

function readStep(raw: string | null): number {
  if (raw === DONE) {
    return STEPS.length
  }
  const index = Number(raw)
  return raw !== null && Number.isInteger(index) && index >= 0 && index < STEPS.length ? index : 0
}

/* The basics, one after another once the universe has begun. `skip` marks them known (a resumed universe does); whether the player wants tips at all is for `Hints`. */
export class Onboarding {
  private step: number
  private sawFirstStar = false
  private stepSince: number | null = null
  private holdUntil: number | null = null
  private readonly done = new Set<OnboardingSignal>()

  constructor(private readonly storage: KeyValueStorage) {
    this.step = readStep(storage.get(ONBOARDING_KEY))
  }

  get hint(): string | null {
    if (this.isDone() || this.waitingForStar()) {
      return null
    }
    return STEPS[this.step].hint
  }

  lineAt(now: number): HintLine | null {
    if (this.holdUntil !== null && now < this.holdUntil) {
      return null
    }
    const text = this.hint
    return text === null ? null : { text, prompt: false }
  }

  notify(signal: OnboardingSignal, now: number): void {
    if (signal === 'bang') {
      this.holdUntil = now + HOLD_AFTER_BANG_MS
    }
    if (signal === 'firstStar') {
      this.sawFirstStar = true
      return
    }
    if (signal === 'tick') {
      this.tick(now)
      return
    }
    if (signal === 'selected' && !this.sawFirstStar) {
      return
    }
    this.done.add(signal)
    this.settle()
  }

  skip(): void {
    this.step = STEPS.length
    this.stepSince = null
    this.persist()
  }

  reset(): void {
    this.step = 0
    this.stepSince = null
    this.done.clear()
    this.persist()
  }

  private settle(): void {
    let moved = false
    while (!this.isDone() && STEPS[this.step].completes.some((signal) => this.done.has(signal))) {
      this.step++
      this.stepSince = null
      moved = true
    }
    if (moved) {
      this.persist()
    }
  }

  private isDone(): boolean {
    return this.step >= STEPS.length
  }

  private waitingForStar(): boolean {
    return !this.isDone() && STEPS[this.step].needsFirstStar && !this.sawFirstStar
  }

  private tick(now: number): void {
    if (this.isDone() || this.waitingForStar()) {
      this.stepSince = null
      return
    }
    if (this.stepSince === null) {
      this.stepSince = now
      return
    }
    if (now - this.stepSince >= AUTO_ADVANCE_MS) {
      this.advance()
    }
  }

  private advance(): void {
    this.step++
    this.stepSince = null
    this.settle()
    this.persist()
  }

  private persist(): void {
    this.storage.set(ONBOARDING_KEY, this.isDone() ? DONE : String(this.step))
  }
}

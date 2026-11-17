import type { HintLine } from './onboarding'

export const STAR_PROMPT_AFTER_MS = 40000
export const PROMPT_HOLD_MS = 10000

export type MilestoneSignal = 'bang' | 'star' | 'galaxy' | 'habitable' | 'logBadge' | 'tick'
export type FirstKind = 'star' | 'galaxy' | 'habitable'

export const PROMPT_TEXT = {
  stars: 'Stars take a while · ] speeds time up',
  galaxy: 'A galaxy has formed · click its name',
  habitable: 'A habitable world · press N to visit',
  log: 'L opens the event log',
} as const

export type PromptId = keyof typeof PROMPT_TEXT

export class Milestones {
  private bangAt: number | null = null
  private now = 0
  private sawStar = false
  private readonly fired = new Set<PromptId>()
  private readonly firsts = new Set<FirstKind>()
  private readonly queue: string[] = []
  private active: { text: string; until: number } | null = null
  private pendingPulse: 'nextWorld' | null = null

  constructor(private readonly onFirst: (kind: FirstKind, at: number) => void) {}

  get line(): HintLine | null {
    return this.active !== null && this.now < this.active.until ? { text: this.active.text, prompt: true } : null
  }

  takePulse(): 'nextWorld' | null {
    const pulse = this.pendingPulse
    this.pendingPulse = null
    return pulse
  }

  notify(signal: MilestoneSignal, now: number): void {
    this.now = now
    if (signal === 'bang') {
      this.bangAt = now
    } else if (signal === 'star') {
      this.first('star', now)
      this.sawStar = true
    } else if (signal === 'galaxy') {
      this.first('galaxy', now)
      this.prompt('galaxy')
    } else if (signal === 'habitable') {
      this.first('habitable', now)
      if (this.prompt('habitable')) {
        this.pendingPulse = 'nextWorld'
      }
    } else if (signal === 'logBadge') {
      this.prompt('log')
    }
    if (this.bangAt !== null && !this.sawStar && now - this.bangAt >= STAR_PROMPT_AFTER_MS) {
      this.prompt('stars')
    }
    this.advance()
  }

  private first(kind: FirstKind, at: number): void {
    if (this.firsts.has(kind)) {
      return
    }
    this.firsts.add(kind)
    this.onFirst(kind, at)
  }

  private prompt(id: PromptId): boolean {
    if (this.fired.has(id)) {
      return false
    }
    this.fired.add(id)
    this.queue.push(PROMPT_TEXT[id])
    return true
  }

  private advance(): void {
    if (this.active !== null && this.now >= this.active.until) {
      this.active = null
    }
    if (this.active === null) {
      const text = this.queue.shift()
      if (text !== undefined) {
        this.active = { text, until: this.now + PROMPT_HOLD_MS }
      }
    }
  }
}

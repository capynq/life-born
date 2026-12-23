import type { HintLine } from './onboarding'

export const STAR_PROMPT_AFTER_MS = 40000
export const PROMPT_HOLD_MS = 10000

export type MilestoneSignal = 'bang' | 'star' | 'galaxy' | 'habitable' | 'closeup' | 'logBadge' | 'civ' | 'tick'
export type FirstKind = 'star' | 'galaxy' | 'habitable' | 'closeup'

export const PROMPT_TEXT = {
  stars: 'Stars take a while · ] speeds time up',
  galaxy: 'A galaxy has formed · press G to find it',
  habitable: 'A habitable world · press N to visit',
  log: 'L opens Story',
  civ: 'A civilisation spreads · a line in its colour rings its stars, and the list on the left names every one (V fills them with glass)',
} as const

export type PromptId = keyof typeof PROMPT_TEXT

export interface MilestonesState {
  bangAt: number | null
  now: number
  sawStar: boolean
  fired: PromptId[]
  firsts: FirstKind[]
  queue: PromptId[]
  satisfied: PromptId[]
  active: { id: PromptId; until: number } | null
  pendingPulse: 'nextWorld' | null
}

export class Milestones {
  private bangAt: number | null = null
  private now = 0
  private sawStar = false
  private readonly fired = new Set<PromptId>()
  private readonly firsts = new Set<FirstKind>()
  private readonly queue: PromptId[] = []
  private readonly satisfied = new Set<PromptId>()
  private active: { id: PromptId; until: number } | null = null
  private pendingPulse: 'nextWorld' | null = null

  constructor(private readonly onFirst: (kind: FirstKind, at: number) => void) {}

  exportState(): MilestonesState {
    return {
      bangAt: this.bangAt,
      now: this.now,
      sawStar: this.sawStar,
      fired: [...this.fired],
      firsts: [...this.firsts],
      queue: [...this.queue],
      satisfied: [...this.satisfied],
      active: this.active === null ? null : { ...this.active },
      pendingPulse: this.pendingPulse,
    }
  }

  importState(state: MilestonesState): void {
    this.bangAt = state.bangAt
    this.now = state.now
    this.sawStar = state.sawStar
    this.fired.clear()
    for (const id of state.fired) {
      this.fired.add(id)
    }
    this.firsts.clear()
    for (const kind of state.firsts) {
      this.firsts.add(kind)
    }
    this.queue.splice(0, this.queue.length, ...state.queue)
    this.satisfied.clear()
    for (const id of state.satisfied) {
      this.satisfied.add(id)
    }
    this.active = state.active === null ? null : { ...state.active }
    this.pendingPulse = state.pendingPulse
  }

  get line(): HintLine | null {
    return this.active !== null && this.now < this.active.until ? { text: PROMPT_TEXT[this.active.id], prompt: true } : null
  }

  has(kind: FirstKind): boolean {
    return this.firsts.has(kind)
  }

  takePulse(): 'nextWorld' | null {
    const pulse = this.pendingPulse
    this.pendingPulse = null
    return pulse
  }

  retract(id: PromptId): void {
    const at = this.queue.indexOf(id)
    if (at >= 0) {
      this.queue.splice(at, 1)
    }
    if (this.active?.id === id) {
      this.active = null
    }
    this.fired.delete(id)
    this.advance()
  }

  markDone(id: PromptId): void {
    this.satisfied.add(id)
    this.advance()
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
    } else if (signal === 'closeup') {
      this.first('closeup', now)
    } else if (signal === 'logBadge') {
      this.prompt('log')
    } else if (signal === 'civ') {
      this.prompt('civ')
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
    if (this.fired.has(id) || this.satisfied.has(id)) {
      return false
    }
    this.fired.add(id)
    this.queue.push(id)
    return true
  }

  private advance(): void {
    if (this.active !== null && (this.now >= this.active.until || this.satisfied.has(this.active.id))) {
      this.active = null
    }
    while (this.active === null) {
      const id = this.queue.shift()
      if (id === undefined) {
        return
      }
      if (!this.satisfied.has(id)) {
        this.active = { id, until: this.now + PROMPT_HOLD_MS }
      }
    }
  }
}

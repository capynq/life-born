import { say } from './messages'
import type { KeyValueStorage } from './onboarding'

export const CLOSE_HINT_PREFIX = 'lifeborn.closeHint.'

export type CloseHintId = 'wheelBlocked' | 'firstClose' | 'firstCloseMap' | 'firstCloseStill'

const HINT_TEXT: Record<CloseHintId, () => string> = {
  wheelBlocked: () => say('closeWheelBlocked').text,
  firstClose: () => say('closeFirstHint').text,
  firstCloseMap: () => say('closeFirstHintMap').text,
  firstCloseStill: () => say('closeFirstHintStill').text,
}

export class CloseHints {
  private readonly fired = new Set<CloseHintId>()
  private takeAway: (() => void) | null = null

  constructor(
    private readonly store: KeyValueStorage,
    private readonly show: (text: string) => void | (() => void),
  ) {}

  fire(id: CloseHintId): boolean {
    if (this.fired.has(id)) {
      return false
    }
    this.fired.add(id)
    const key = CLOSE_HINT_PREFIX + id
    if (this.store.get(key) !== null) {
      return false
    }
    this.store.set(key, 'shown')
    const takeAway = this.show(HINT_TEXT[id]())
    if (id !== 'wheelBlocked') {
      this.takeAway?.()
      this.takeAway = takeAway || null
    }
    return true
  }

  /* What a hint says of the close-up is no use once the view has left it. */
  leftCloseUp(): void {
    this.takeAway?.()
    this.takeAway = null
  }
}

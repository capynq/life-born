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

/* Said of a wheel that did nothing: an answer, not a tip, so it comes with the tips off too. */
const ANSWER: CloseHintId = 'wheelBlocked'
const SHOWN = 'shown'
const UNSEEN = ''

export class CloseHints {
  private readonly fired = new Set<CloseHintId>()
  private takeAway: (() => void) | null = null

  constructor(
    private readonly store: KeyValueStorage,
    private readonly show: (text: string) => void | (() => void),
    private readonly tipsOn: () => boolean = () => true,
  ) {}

  fire(id: CloseHintId): boolean {
    if (this.fired.has(id) || (id !== ANSWER && !this.tipsOn())) {
      return false
    }
    this.fired.add(id)
    const key = CLOSE_HINT_PREFIX + id
    if (this.store.get(key) === SHOWN) {
      return false
    }
    this.store.set(key, SHOWN)
    const takeAway = this.show(HINT_TEXT[id]())
    if (id !== ANSWER) {
      this.takeAway?.()
      this.takeAway = takeAway || null
    }
    return true
  }

  /* The tips among them may be shown once more. */
  again(): void {
    for (const id of Object.keys(HINT_TEXT) as CloseHintId[]) {
      if (id !== ANSWER) {
        this.fired.delete(id)
        this.store.set(CLOSE_HINT_PREFIX + id, UNSEEN)
      }
    }
  }

  /* What a hint says of the close-up is no use once the view has left it. */
  leftCloseUp(): void {
    this.takeAway?.()
    this.takeAway = null
  }
}

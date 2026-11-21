import { Codex } from '../ui/codex'
import type { FeedWorld } from '../ui/feedPolicy'
import { pickCalendarEntry } from '../ui/calendar'
import type { FocusTarget } from '../ui/feedTypes'
import type { KeyValueStorage } from '../ui/onboarding'
import { say } from '../ui/messages'
import type { TipLayer } from '../ui/tooltip'
import type { Toasts } from '../ui/toasts'

export interface CodexWiringDeps {
  ui: HTMLElement
  tips: TipLayer
  storage: KeyValueStorage
  world: FeedWorld
  toasts: Pick<Toasts, 'push'>
  focus: (target: FocusTarget) => void
  jumpToStar: (key: number) => void
  showPlaceOf: (key: number) => void
}

export function wireCodex(d: CodexWiringDeps): Codex {
  return new Codex(d.ui, d.tips, d.storage, {
    onStar: d.jumpToStar,
    onShowPlace: d.showPlaceOf,
    onPick: (entry) => {
      pickCalendarEntry(entry, d.world, {
        focus: d.focus,
        gone: () => {
          d.toasts.push([say('calendarGone').text])
        },
      })
    },
    onActivate: (entry) => {
      d.focus(entry)
    },
  })
}

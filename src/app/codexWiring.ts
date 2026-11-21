import { pickCalendarEntry } from '../ui/calendar'
import { Codex } from '../ui/codex'
import type { FeedWorld } from '../ui/feedPolicy'
import type { FocusTarget } from '../ui/feedTypes'
import { say } from '../ui/messages'
import type { TipLayer } from '../ui/tooltip'
import type { Toasts } from '../ui/toasts'
import type { SavedBook } from './savedBodies'
import { savedRowsOf, type SavedRowsDeps } from './savedRows'

export interface CodexWiringDeps {
  ui: HTMLElement
  tips: TipLayer
  world: FeedWorld
  toasts: Pick<Toasts, 'push'>
  focus: (target: FocusTarget) => void
  book: SavedBook
  saved: () => Omit<SavedRowsDeps, 'book' | 'focus'>
}

export function wireCodex(d: CodexWiringDeps): Codex {
  return new Codex(d.ui, d.tips, {
    onActivate: (entry) => {
      d.focus(entry)
    },
    onPick: (entry) => {
      pickCalendarEntry(entry, d.world, {
        focus: d.focus,
        gone: () => {
          d.toasts.push([say('calendarGone').text])
        },
      })
    },
    isSavedSubject: (subject) => d.book.isSavedSubject(subject),
    isSavedBody: (subject) => d.book.isSavedBody(subject),
    savedRows: () => savedRowsOf({ ...d.saved(), book: d.book, focus: (subject) => d.focus({ subject: { ...subject, sysId: undefined }, time: 0 }) }),
  })
}

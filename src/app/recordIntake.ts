import type { FeedWorld } from '../ui/feedPolicy'
import { recordDraft } from '../ui/feedPolicy'
import { starSubject } from '../ui/feedText'
import type { FocusTarget } from '../ui/feedTypes'
import type { PinnedRecord } from '../ui/recordPush'
import { say } from '../ui/messages'
import { SavedToastGate } from '../ui/savedToasts'
import type { ToastSink } from '../ui/toastPolicy'
import type { FeedRecord } from '../worker/feed'

export interface RecordIntakeDeps {
  feed: { pushRecords(batch: readonly FeedRecord[], saved: (record: FeedRecord) => boolean): PinnedRecord[] }
  world: FeedWorld
  toasts: Pick<ToastSink, 'push'>
  isBookmarked: (id: number) => boolean
  isPlanetSaved?: (sysId: number, planet: number) => boolean
  followBookmarks?: (batch: readonly FeedRecord[]) => void
  flushStories: () => void
  now?: () => number
}

/* One batch of feed records: the log rows, the saved-body toasts, the first-quasar toast, then the bookmarks that follow a star into its remnant. */
export class RecordIntake {
  private readonly savedGate = new SavedToastGate()

  constructor(private readonly d: RecordIntakeDeps) {}

  intake(batch: readonly FeedRecord[]): void {
    const pinned = this.d.feed.pushRecords(batch, (r) => this.isSaved(r))
    this.savedToasts(batch)
    this.firstToasts(pinned)
    this.d.followBookmarks?.(batch)
    this.d.flushStories()
  }

  private isSaved(r: FeedRecord): boolean {
    return this.d.isBookmarked(r.subjectId) || (r.type === 'planetStripped' && this.d.isPlanetSaved?.(r.subjectId, r.value) === true)
  }

  private firstToasts(pinned: readonly PinnedRecord[]): void {
    for (const { pin, record } of pinned) {
      if (pin === 'firstQuasar') {
        const where: FocusTarget = { subject: starSubject(record.subjectId), x: record.x, y: record.y, time: record.time }
        this.d.toasts.push([{ ...say('firstQuasar', this.d.world.galaxyNameOfBody(record.subjectId)), where }])
      }
    }
  }

  private savedToasts(batch: readonly FeedRecord[]): void {
    const now = this.d.now?.() ?? performance.now()
    for (const r of batch) {
      if (!this.isSaved(r) || !this.savedGate.admit(r, now)) {
        continue
      }
      const draft = recordDraft(r, this.d.world)
      const where: FocusTarget = { subject: r.type === 'planetStripped' ? draft.subject : starSubject(r.subjectId), x: r.x, y: r.y, time: r.time }
      this.d.toasts.push([{ ...say('savedEvent', draft.text), where }])
    }
  }
}

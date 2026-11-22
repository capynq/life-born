import type { FeedRecord } from '../worker/feed'
import { recordDraft } from './feedDraft'
import type { FeedLog } from './feedLog'
import type { FeedWorld, PinKey } from './feedTypes'

export interface PinnedRecord {
  pin: PinKey
  record: FeedRecord
}

/* A saved body's loss keeps its own row, so it is never folded into an "N worlds lost" group. Returns the records that took a first-of-its-kind pin. */
export function pushRecords(log: FeedLog, world: FeedWorld, records: readonly FeedRecord[], saved: (record: FeedRecord) => boolean): PinnedRecord[] {
  const pinned: PinnedRecord[] = []
  for (const record of records) {
    const draft = recordDraft(record, world)
    const entry = log.push(saved(record) ? { ...draft, group: undefined, groupLabel: undefined } : draft)
    if (entry.pinned === true && entry.pin !== undefined) {
      pinned.push({ pin: entry.pin, record })
    }
  }
  return pinned
}

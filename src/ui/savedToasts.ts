import type { FeedRecord } from '../worker/feed'

export const SAVED_TOAST_GAP_MS = 20000

export class SavedToastGate {
  private readonly last = new Map<string, number>()

  admit(record: Pick<FeedRecord, 'subjectId' | 'type'> & { value?: number }, now: number): boolean {
    const key = record.type === 'planetStripped' ? `${record.subjectId}:${record.type}:${record.value}` : `${record.subjectId}:${record.type}`
    const previous = this.last.get(key)
    if (previous !== undefined && now - previous < SAVED_TOAST_GAP_MS) {
      return false
    }
    this.last.set(key, now)
    return true
  }
}
